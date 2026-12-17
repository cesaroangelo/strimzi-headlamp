import { describe, expect, it } from 'vitest';
import {
  buildRebalanceResource,
  emptyRebalanceForm,
  isAutoApproved,
  isRebalanceTemplate,
  pendingRebalanceAction,
  proposalRows,
  rebalanceActions,
  rebalancePatch,
  rebalanceState,
  stateChip,
  stateCondition,
  timeAgo,
  validateRebalanceForm,
  type RebalanceFormData,
} from './rebalance';

function rebalance(
  conditions: Array<Record<string, string>>,
  annotations?: Record<string, string>
) {
  return {
    metadata: { name: 'r', annotations },
    status: { conditions: conditions as Array<{ type: string; status: string }> },
  };
}

describe('rebalance state', () => {
  it('reads the state from the condition named after it', () => {
    const r = rebalance([
      { type: 'Warning', status: 'True', message: 'deprecated field' },
      { type: 'ProposalReady', status: 'True', lastTransitionTime: '2026-12-01T10:00:00Z' },
    ]);
    expect(rebalanceState(r)).toBe('ProposalReady');
    expect(stateCondition(r)?.lastTransitionTime).toBe('2026-12-01T10:00:00Z');
  });

  it('has no state before the operator reports one', () => {
    expect(rebalanceState({ metadata: {} })).toBeUndefined();
    expect(rebalanceState(rebalance([{ type: 'Warning', status: 'True' }]))).toBeUndefined();
  });

  it('keeps the error message of a failed rebalance', () => {
    const r = rebalance([
      { type: 'NotReady', status: 'True', message: 'Kafka resource lacks cruiseControl' },
    ]);
    expect(stateCondition(r)?.message).toBe('Kafka resource lacks cruiseControl');
  });

  it.each([
    [undefined, false, 'New', 'default'],
    ['PendingProposal', false, 'Pending proposal', 'default'],
    ['ProposalReady', false, 'Proposal ready', 'info'],
    ['Rebalancing', false, 'Rebalancing', 'info'],
    ['Stopped', false, 'Stopped', 'warning'],
    ['NotReady', false, 'Not ready', 'error'],
    ['Ready', false, 'Ready', 'success'],
    ['ReconciliationPaused', false, 'Paused', 'warning'],
    ['Ready', true, 'Template', 'default'],
  ] as const)('shows %s (template: %s) as %s', (state, template, label, color) => {
    expect(stateChip(state, template)).toEqual({ label, color });
  });
});

describe('rebalance actions', () => {
  it.each([
    [undefined, []],
    ['New', []],
    ['PendingProposal', []],
    ['ProposalReady', ['approve', 'refresh']],
    ['Rebalancing', ['stop']],
    ['Stopped', ['refresh']],
    ['NotReady', ['refresh']],
    ['Ready', ['refresh']],
    ['ReconciliationPaused', []],
  ] as const)('in state %s offers %j', (state, actions) => {
    expect(rebalanceActions(state)).toEqual(actions);
  });

  it('asks for an action with the annotation the operator reads', () => {
    expect(rebalancePatch('approve')).toEqual({
      metadata: { annotations: { 'strimzi.io/rebalance': 'approve' } },
    });
  });

  it('knows an action the operator has not acted on yet', () => {
    expect(pendingRebalanceAction(rebalance([], { 'strimzi.io/rebalance': 'stop' }))).toBe('stop');
    expect(pendingRebalanceAction(rebalance([], { 'strimzi.io/rebalance': 'none' }))).toBe(
      undefined
    );
    expect(pendingRebalanceAction(rebalance([]))).toBeUndefined();
  });

  it('reads the template and auto-approval annotations', () => {
    const r = rebalance([], {
      'strimzi.io/rebalance-template': 'true',
      'strimzi.io/rebalance-auto-approval': 'True',
    });
    expect(isRebalanceTemplate(r)).toBe(true);
    expect(isAutoApproved(r)).toBe(true);
    expect(isRebalanceTemplate(rebalance([]))).toBe(false);
  });
});

describe('proposalRows', () => {
  it('lists the known fields first, with readable names and units', () => {
    const rows = proposalRows({
      recentWindows: 1,
      dataToMoveMB: 0,
      numReplicaMovements: 26,
      onDemandBalancednessScoreAfter: 81.8666802863978,
      excludedBrokersForLeadership: [],
      excludedTopics: [],
      afterBeforeLoadConfigMap: 'my-rebalance',
    });
    expect(rows).toEqual([
      { name: 'Replica movements', value: '26' },
      { name: 'Data to move', value: '0 MB' },
      { name: 'Balancedness after', value: '81.87' },
      { name: 'Metric windows used', value: '1' },
      { name: 'Excluded topics', value: '-' },
      { name: 'afterBeforeLoadConfigMap', value: 'my-rebalance' },
    ]);
  });

  it('has no rows before there is a proposal', () => {
    expect(proposalRows(undefined)).toEqual([]);
  });
});

describe('rebalance form', () => {
  const form = (change: Partial<RebalanceFormData> = {}) =>
    emptyRebalanceForm({ name: 'rb', namespace: 'kafka', cluster: 'main', ...change });

  it('accepts a full rebalance with nothing else set', () => {
    expect(validateRebalanceForm(form())).toEqual({});
  });

  it('needs a name and a Kafka cluster', () => {
    expect(validateRebalanceForm(emptyRebalanceForm())).toMatchObject({
      name: 'Required',
      namespace: 'Required',
      cluster: 'Required',
    });
  });

  it.each([
    ['', 'Required for this mode'],
    ['3, x', '"x" is not a broker ID'],
    ['3 -1', '"-1" is not a broker ID'],
    ['3, 3', 'A broker ID is listed twice'],
  ])('refuses the brokers "%s" for add-brokers', (brokers, message) => {
    expect(validateRebalanceForm(form({ mode: 'add-brokers', brokers })).brokers).toBe(message);
  });

  it('ignores the brokers of a full rebalance', () => {
    expect(validateRebalanceForm(form({ brokers: 'junk' }))).toEqual({});
  });

  it('refuses a goal that is not a class name', () => {
    expect(validateRebalanceForm(form({ goals: 'RackAwareGoal, disk goal!' })).goals).toBe(
      '"goal!" is not a goal name'
    );
  });

  it('creates a full rebalance with an empty spec', () => {
    expect(buildRebalanceResource(form())).toEqual({
      kind: 'KafkaRebalance',
      metadata: { name: 'rb', namespace: 'kafka', labels: { 'strimzi.io/cluster': 'main' } },
      spec: {},
    });
  });

  it('creates a rebalance with its brokers, goals and approval', () => {
    const resource = buildRebalanceResource(
      form({
        mode: 'remove-brokers',
        brokers: '13 14',
        goals: 'RackAwareGoal,ReplicaCapacityGoal',
        skipHardGoalCheck: true,
        autoApprove: true,
      })
    );
    expect(resource.metadata.annotations).toEqual({
      'strimzi.io/rebalance-auto-approval': 'true',
    });
    expect(resource.spec).toEqual({
      mode: 'remove-brokers',
      brokers: [13, 14],
      goals: ['RackAwareGoal', 'ReplicaCapacityGoal'],
      skipHardGoalCheck: true,
    });
  });

  it('leaves out the hard goal check once the goals are cleared', () => {
    const resource = buildRebalanceResource(form({ goals: ' ', skipHardGoalCheck: true }));
    expect(resource.spec).toEqual({});
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  it.each([
    ['2026-12-02T11:59:40Z', 'just now'],
    ['2026-12-02T11:59:00Z', '1 minute ago'],
    ['2026-12-02T11:15:00Z', '45 minutes ago'],
    ['2026-12-02T09:00:00Z', '3 hours ago'],
    ['2026-11-30T12:00:00Z', '2 days ago'],
  ])('says %s is %s', (iso, text) => {
    expect(timeAgo(iso, now)).toBe(text);
  });

  it('says nothing without a valid time', () => {
    expect(timeAgo(undefined, now)).toBeUndefined();
    expect(timeAgo('yesterday', now)).toBeUndefined();
  });
});
