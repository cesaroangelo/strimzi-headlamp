/**
 * KafkaRebalance: its state, the actions it accepts, its proposal, and the
 * form that creates one.
 *
 * The operator reports the state as a condition whose type is the state's
 * name. The user acts by setting the `strimzi.io/rebalance` annotation to
 * `approve`, `refresh` or `stop`; the operator removes it once it has acted.
 * @see https://strimzi.io/docs/operators/latest/deploying.html#proc-approving-optimization-proposal-str
 */
import type { NewResource } from './strimziApi';
import { onlyErrors, validateResourceName } from './validation';

export const REBALANCE_ANNOTATION = 'strimzi.io/rebalance';
export const AUTO_APPROVAL_ANNOTATION = 'strimzi.io/rebalance-auto-approval';
export const TEMPLATE_ANNOTATION = 'strimzi.io/rebalance-template';

export const REBALANCE_STATES = [
  'New',
  'PendingProposal',
  'ProposalReady',
  'Rebalancing',
  'Stopped',
  'NotReady',
  'Ready',
  'ReconciliationPaused',
] as const;

export type RebalanceState = (typeof REBALANCE_STATES)[number];
export type RebalanceAction = 'approve' | 'refresh' | 'stop';

interface Condition {
  type: string;
  status?: string;
  message?: string;
  lastTransitionTime?: string;
}

interface RebalanceLike {
  metadata: { annotations?: Record<string, string> };
  status?: { conditions?: Condition[] };
}

/** The condition that carries the state, with its message and time. */
export function stateCondition(rebalance: RebalanceLike): Condition | undefined {
  return rebalance.status?.conditions?.find(condition =>
    (REBALANCE_STATES as readonly string[]).includes(condition.type)
  );
}

export function rebalanceState(rebalance: RebalanceLike): RebalanceState | undefined {
  return stateCondition(rebalance)?.type as RebalanceState | undefined;
}

/** The operator's message when the rebalance failed, such as a missing Cruise Control. */
export function failureMessage(rebalance: RebalanceLike): string | undefined {
  const condition = stateCondition(rebalance);
  return condition?.type === 'NotReady' ? condition.message || undefined : undefined;
}

const isTrue = (value: string | undefined) => value?.toLowerCase() === 'true';

export function isRebalanceTemplate(rebalance: RebalanceLike): boolean {
  return isTrue(rebalance.metadata.annotations?.[TEMPLATE_ANNOTATION]);
}

export function isAutoApproved(rebalance: RebalanceLike): boolean {
  return isTrue(rebalance.metadata.annotations?.[AUTO_APPROVAL_ANNOTATION]);
}

export function pendingRebalanceAction(rebalance: RebalanceLike): RebalanceAction | undefined {
  const value = rebalance.metadata.annotations?.[REBALANCE_ANNOTATION];
  return value === 'approve' || value === 'refresh' || value === 'stop' ? value : undefined;
}

/**
 * Actions offered in each state. The operator accepts a few more, such as
 * stopping a pending proposal; these are the ones its guide describes.
 */
const ACTIONS: Partial<Record<RebalanceState, RebalanceAction[]>> = {
  ProposalReady: ['approve', 'refresh'],
  Rebalancing: ['stop'],
  Stopped: ['refresh'],
  NotReady: ['refresh'],
  Ready: ['refresh'],
};

export function rebalanceActions(state: RebalanceState | undefined): RebalanceAction[] {
  return state ? (ACTIONS[state] ?? []) : [];
}

export function rebalancePatch(action: RebalanceAction) {
  return { metadata: { annotations: { [REBALANCE_ANNOTATION]: action } } };
}

const LABELS: Record<RebalanceState, string> = {
  New: 'New',
  PendingProposal: 'Pending proposal',
  ProposalReady: 'Proposal ready',
  Rebalancing: 'Rebalancing',
  Stopped: 'Stopped',
  NotReady: 'Not ready',
  Ready: 'Ready',
  ReconciliationPaused: 'Paused',
};

export type StateColor = 'success' | 'error' | 'warning' | 'info' | 'default';

const COLORS: Record<RebalanceState, StateColor> = {
  New: 'default',
  PendingProposal: 'default',
  ProposalReady: 'info',
  Rebalancing: 'info',
  Stopped: 'warning',
  NotReady: 'error',
  Ready: 'success',
  ReconciliationPaused: 'warning',
};

/** Label and colour of the state chip. A template has no state of its own. */
export function stateChip(
  state: RebalanceState | undefined,
  template = false
): { label: string; color: StateColor } {
  if (template) return { label: 'Template', color: 'default' };
  const known = state ?? 'New';
  return { label: LABELS[known], color: COLORS[known] };
}

/** Fields of the proposal, in the order they matter for a decision. */
const RESULT_FIELDS: Array<[key: string, label: string, unit?: string]> = [
  ['numReplicaMovements', 'Replica movements'],
  ['dataToMoveMB', 'Data to move', 'MB'],
  ['numLeaderMovements', 'Leader movements'],
  ['numIntraBrokerReplicaMovements', 'Replica movements between disks'],
  ['intraBrokerDataToMoveMB', 'Data to move between disks', 'MB'],
  ['onDemandBalancednessScoreBefore', 'Balancedness before'],
  ['onDemandBalancednessScoreAfter', 'Balancedness after'],
  ['monitoredPartitionsPercentage', 'Partitions covered', '%'],
  ['recentWindows', 'Metric windows used'],
  ['excludedTopics', 'Excluded topics'],
];

function formatValue(value: unknown, unit?: string): string {
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '-';
  if (typeof value === 'number') {
    const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
    return unit ? `${text} ${unit}` : text;
  }
  if (value === null || value === undefined || value === '') return '-';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * Rows for the proposal table: the known fields with readable names, then
 * any other field Cruise Control returns, under its own name. Empty lists
 * the operator always reports, such as excluded brokers, are left out.
 */
export function proposalRows(
  result: Record<string, unknown> | undefined
): Array<{ name: string; value: string }> {
  if (!result) return [];
  const known = new Set(RESULT_FIELDS.map(([key]) => key));
  const rows = RESULT_FIELDS.filter(([key]) => key in result).map(([key, label, unit]) => ({
    name: label,
    value: formatValue(result[key], unit),
  }));
  for (const [key, value] of Object.entries(result)) {
    if (known.has(key) || (Array.isArray(value) && value.length === 0)) continue;
    rows.push({ name: key, value: formatValue(value) });
  }
  return rows;
}

/** Modes the create form offers. `remove-disks` needs volume IDs; write it in YAML. */
export const FORM_MODES = ['full', 'add-brokers', 'remove-brokers'] as const;
export type FormMode = (typeof FORM_MODES)[number];

export const MODE_HELP: Record<FormMode, string> = {
  full: 'Balance the partitions across all brokers',
  'add-brokers': 'Move partitions to brokers just added',
  'remove-brokers': 'Move partitions off brokers you are about to remove',
};

export interface RebalanceFormData {
  name: string;
  k8sCluster: string;
  namespace: string;
  cluster: string;
  mode: FormMode;
  /** Broker IDs as typed, separated by commas or spaces. */
  brokers: string;
  /** Goal names as typed, separated by commas or spaces. Empty uses the defaults. */
  goals: string;
  skipHardGoalCheck: boolean;
  autoApprove: boolean;
}

export type RebalanceFormErrors = Partial<Record<keyof RebalanceFormData, string>>;

export function emptyRebalanceForm(target: Partial<RebalanceFormData> = {}): RebalanceFormData {
  return {
    name: '',
    k8sCluster: '',
    namespace: '',
    cluster: '',
    mode: 'full',
    brokers: '',
    goals: '',
    skipHardGoalCheck: false,
    autoApprove: false,
    ...target,
  };
}

const words = (text: string) => text.split(/[\s,]+/).filter(Boolean);

function validateBrokers(form: RebalanceFormData): string | undefined {
  if (form.mode === 'full') return undefined;
  const ids = words(form.brokers);
  if (ids.length === 0) return 'Required for this mode';
  const bad = ids.find(id => !/^\d+$/.test(id));
  if (bad) return `"${bad}" is not a broker ID`;
  if (new Set(ids.map(Number)).size !== ids.length) return 'A broker ID is listed twice';
  return undefined;
}

function validateGoals(goals: string): string | undefined {
  const bad = words(goals).find(goal => !/^[A-Za-z][A-Za-z0-9]*$/.test(goal));
  return bad ? `"${bad}" is not a goal name` : undefined;
}

export function validateRebalanceForm(form: RebalanceFormData): RebalanceFormErrors {
  return onlyErrors<keyof RebalanceFormData>({
    name: validateResourceName(form.name),
    namespace: form.namespace ? undefined : 'Required',
    cluster: form.cluster ? undefined : 'Required',
    brokers: validateBrokers(form),
    goals: validateGoals(form.goals),
  });
}

/** The resource to create. Unset options are left out, so Strimzi's defaults apply. */
export function buildRebalanceResource(form: RebalanceFormData): NewResource {
  const spec: Record<string, unknown> = {};
  if (form.mode !== 'full') {
    spec.mode = form.mode;
    spec.brokers = words(form.brokers).map(Number);
  }
  const goals = words(form.goals);
  // The form offers the check only with goals: it stays out once they are cleared.
  if (goals.length > 0) {
    spec.goals = goals;
    if (form.skipHardGoalCheck) spec.skipHardGoalCheck = true;
  }

  return {
    kind: 'KafkaRebalance',
    metadata: {
      name: form.name,
      namespace: form.namespace,
      labels: { 'strimzi.io/cluster': form.cluster },
      ...(form.autoApprove && { annotations: { [AUTO_APPROVAL_ANNOTATION]: 'true' } }),
    },
    spec,
  };
}

/** "12 minutes ago", for the time a proposal was made. Undefined without a valid time. */
export function timeAgo(iso: string | undefined, now: Date = new Date()): string | undefined {
  const then = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(then)) return undefined;
  const minutes = Math.floor((now.getTime() - then) / 60000);
  const unit = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'} ago`;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return unit(minutes, 'minute');
  if (minutes < 60 * 24) return unit(Math.floor(minutes / 60), 'hour');
  return unit(Math.floor(minutes / (60 * 24)), 'day');
}
