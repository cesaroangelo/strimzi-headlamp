/**
 * KafkaMirrorMaker2 in both shapes of its API.
 *
 * In the older shape, only in `v1beta2`, the spec lists Kafka clusters in
 * `clusters` and names them by alias: `connectCluster` is the one Connect
 * runs against, and each mirror has a `sourceCluster` and a `targetCluster`.
 * In the `v1` shape there is one `target`, where Connect runs, and each
 * mirror has its `source`. The last 0.x releases accept both in `v1beta2`.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaMirrorMaker2-reference
 */
import { countFailedTasks, type ConnectorTask } from './connectorActions';
import { getConnectorDesiredState, type KafkaConnectorState } from './resourceHelpers';

interface ClusterSpec {
  alias?: string;
  bootstrapServers?: string;
  groupId?: string;
  config?: Record<string, unknown>;
}

interface ConnectorSpec {
  state?: KafkaConnectorState;
  /** Older form of `state: paused`, only in `v1beta2`. */
  pause?: boolean;
}

export interface MirrorSpec {
  /** `v1` shape. */
  source?: ClusterSpec;
  /** Older shape: aliases of entries in `spec.clusters`. */
  sourceCluster?: string;
  targetCluster?: string;
  sourceConnector?: ConnectorSpec;
  checkpointConnector?: ConnectorSpec;
  /** Only in the older shape. */
  heartbeatConnector?: ConnectorSpec;
  topicsPattern?: string;
  topicsExcludePattern?: string;
  /** Older name of `topicsExcludePattern`. */
  topicsBlacklistPattern?: string;
  groupsPattern?: string;
  groupsExcludePattern?: string;
  /** Older name of `groupsExcludePattern`. */
  groupsBlacklistPattern?: string;
}

export interface MirrorMaker2Spec {
  /** Required in `v1`; `v1beta2` defaults to 3. */
  replicas?: number;
  version?: string;
  /** `v1` shape. */
  target?: ClusterSpec;
  mirrors?: MirrorSpec[];
  /** Older shape. */
  connectCluster?: string;
  clusters?: ClusterSpec[];
}

/** A connector as the Kafka Connect REST API reports it. */
export interface ConnectorStatus {
  name?: string;
  type?: string;
  connector?: { state?: string; worker_id?: string; trace?: string };
  tasks?: ConnectorTask[];
}

export interface MirrorMaker2Status {
  url?: string;
  replicas?: number;
  connectors?: ConnectorStatus[];
  autoRestartStatuses?: Array<{ connectorName?: string; count?: number }>;
}

export interface MirrorMaker2Like {
  spec?: MirrorMaker2Spec;
  status?: MirrorMaker2Status;
}

/** A Kafka cluster MirrorMaker 2 reads from or writes to. */
export interface MirrorCluster {
  alias: string;
  bootstrapServers?: string;
}

function byAlias(spec: MirrorMaker2Spec, alias: string | undefined): MirrorCluster | undefined {
  if (!alias) return undefined;
  const cluster = spec.clusters?.find(c => c.alias === alias);
  return { alias, bootstrapServers: cluster?.bootstrapServers };
}

function fromSpec(cluster: ClusterSpec): MirrorCluster {
  return { alias: cluster.alias ?? '', bootstrapServers: cluster.bootstrapServers };
}

/** The Kafka cluster Connect runs against, which MirrorMaker 2 writes to. */
export function mirrorMakerTarget(mm2: MirrorMaker2Like): MirrorCluster | undefined {
  const spec = mm2.spec ?? {};
  return spec.target ? fromSpec(spec.target) : byAlias(spec, spec.connectCluster);
}

/** Connect group of the target, where Connect keeps its own state. */
export function mirrorMakerGroupId(mm2: MirrorMaker2Like): string | undefined {
  const spec = mm2.spec ?? {};
  if (spec.target) return spec.target.groupId;
  const config = spec.clusters?.find(c => c.alias === spec.connectCluster)?.config;
  const groupId = config?.['group.id'];
  return typeof groupId === 'string' ? groupId : undefined;
}

export type MirrorConnectorName = 'Source' | 'Checkpoint' | 'Heartbeat';

export interface Mirror {
  source?: MirrorCluster;
  target?: MirrorCluster;
  topics?: string;
  excludedTopics?: string;
  groups?: string;
  excludedGroups?: string;
  /** The connectors the mirror asks for, with the state the spec gives each. */
  connectors: Array<{ name: MirrorConnectorName; state: KafkaConnectorState }>;
}

const CONNECTORS: Array<[keyof MirrorSpec, MirrorConnectorName]> = [
  ['sourceConnector', 'Source'],
  ['checkpointConnector', 'Checkpoint'],
  ['heartbeatConnector', 'Heartbeat'],
];

export function mirrorMakerMirrors(mm2: MirrorMaker2Like): Mirror[] {
  const spec = mm2.spec ?? {};
  const target = mirrorMakerTarget(mm2);
  return (spec.mirrors ?? []).map(mirror => ({
    source: mirror.source ? fromSpec(mirror.source) : byAlias(spec, mirror.sourceCluster),
    // In the `v1` shape every mirror writes to the one target.
    target: mirror.targetCluster ? byAlias(spec, mirror.targetCluster) : target,
    topics: mirror.topicsPattern,
    excludedTopics: mirror.topicsExcludePattern ?? mirror.topicsBlacklistPattern,
    groups: mirror.groupsPattern,
    excludedGroups: mirror.groupsExcludePattern ?? mirror.groupsBlacklistPattern,
    connectors: CONNECTORS.flatMap(([key, name]) => {
      const connector = mirror[key] as ConnectorSpec | undefined;
      return connector ? [{ name, state: getConnectorDesiredState({ spec: connector }) }] : [];
    }),
  }));
}

/** The clusters MirrorMaker 2 reads from, each once, by alias. */
export function mirrorMakerSources(mirrors: Mirror[]): MirrorCluster[] {
  const byAlias = new Map<string, MirrorCluster>();
  for (const mirror of mirrors) {
    if (mirror.source?.alias && !byAlias.has(mirror.source.alias)) {
      byAlias.set(mirror.source.alias, mirror.source);
    }
  }
  return [...byAlias.values()];
}

/** A cluster as text, for one that is not a Kafka cluster in view: `alias (servers)`. */
export function describeMirrorCluster(cluster: MirrorCluster | undefined): string {
  if (!cluster) return '-';
  return cluster.bootstrapServers
    ? `${cluster.alias} (${cluster.bootstrapServers})`
    : cluster.alias;
}

/** A connector MirrorMaker 2 runs, as Kafka Connect reports it. */
export interface MirrorConnector {
  name: string;
  state?: string;
  trace?: string;
  tasks: ConnectorTask[];
  autoRestarts?: number;
}

export function mirrorMakerConnectors(mm2: MirrorMaker2Like): MirrorConnector[] {
  const status = mm2.status ?? {};
  const restarts = new Map(
    (status.autoRestartStatuses ?? []).map(entry => [entry.connectorName, entry.count])
  );
  return (status.connectors ?? []).map(connector => ({
    name: connector.name ?? '',
    state: connector.connector?.state,
    trace: connector.connector?.trace,
    tasks: connector.tasks ?? [],
    autoRestarts: restarts.get(connector.name),
  }));
}

export interface ConnectorSummary {
  total: number;
  running: number;
  /** Connectors that failed, or have a failed task. */
  failed: number;
}

export function summariseConnectors(connectors: MirrorConnector[]): ConnectorSummary {
  const is = (state: string | undefined, wanted: string) => state?.toUpperCase() === wanted;
  return {
    total: connectors.length,
    running: connectors.filter(c => is(c.state, 'RUNNING')).length,
    failed: connectors.filter(c => is(c.state, 'FAILED') || countFailedTasks(c.tasks) > 0).length,
  };
}

/** Short text for the list, such as `2/2 running`, or `-` before the operator reports any. */
export function formatConnectorSummary(summary: ConnectorSummary): string {
  if (summary.total === 0) return '-';
  const failed = summary.failed > 0 ? `, ${summary.failed} failed` : '';
  return `${summary.running}/${summary.total} running${failed}`;
}
