/**
 * Pure helpers behind the resource classes.
 *
 * They take plain objects, not KubeObject instances, so tests can call them
 * without loading the Headlamp SDK. The resource classes delegate to them.
 */

interface Condition {
  type: string;
  status: string;
}

export interface WithConditions {
  status?: { conditions?: Condition[] };
}

/** Status of the `Ready` condition: `'True'`, `'False'`, `'Unknown'`, or undefined. */
export function readyConditionStatus(resource: WithConditions): string | undefined {
  return resource.status?.conditions?.find(c => c.type === 'Ready')?.status;
}

export interface KafkaLike {
  spec?: {
    kafka?: { replicas?: number; version?: string };
    zookeeper?: { replicas?: number };
  };
  status?: { kafkaVersion?: string };
}

export function isKRaftMode(kafka: KafkaLike): boolean {
  return !kafka.spec?.zookeeper;
}

export function getClusterMode(kafka: KafkaLike): 'KRaft' | 'ZooKeeper' {
  return isKRaftMode(kafka) ? 'KRaft' : 'ZooKeeper';
}

/**
 * Kafka version: the one set in the spec, or the one the operator reports
 * when the spec leaves it to the operator default.
 */
export function getKafkaVersion(kafka: KafkaLike): string {
  return kafka.spec?.kafka?.version || kafka.status?.kafkaVersion || 'N/A';
}

export interface NodePoolLike {
  spec?: { replicas?: number; roles?: string[] };
}

export interface KafkaNodeSummary {
  /** Kafka nodes in total. Undefined when neither node pools nor the spec say. */
  nodes?: number;
  /** Nodes with the broker role. Only known with node pools. */
  brokers?: number;
  /** Nodes with the controller role. Only known with node pools. */
  controllers?: number;
  /** ZooKeeper nodes, for clusters that still use ZooKeeper. */
  zookeeper?: number;
}

/**
 * Counts the nodes of a Kafka cluster.
 *
 * With node pools the replicas live on the KafkaNodePool resources and
 * `spec.kafka.replicas` is empty, so the pools are the source when there are
 * any. A node with both roles counts once in `nodes`.
 */
export function summariseKafkaNodes(kafka: KafkaLike, pools: NodePoolLike[]): KafkaNodeSummary {
  const zookeeper = kafka.spec?.zookeeper?.replicas;
  if (pools.length === 0) {
    return { nodes: kafka.spec?.kafka?.replicas, zookeeper };
  }
  const count = (role?: string) =>
    pools
      .filter(p => !role || (p.spec?.roles ?? []).includes(role))
      .reduce((sum, p) => sum + (p.spec?.replicas ?? 0), 0);
  return { nodes: count(), brokers: count('broker'), controllers: count('controller'), zookeeper };
}

/** Text for the Replicas column and detail row. */
export function formatKafkaNodes(summary: KafkaNodeSummary): string {
  const { nodes, zookeeper } = summary;
  if (zookeeper !== undefined) return `${zookeeper} ZooKeeper / ${nodes ?? '-'} Kafka`;
  return nodes !== undefined ? String(nodes) : '-';
}

export type KafkaConnectorState = 'running' | 'paused' | 'stopped';

export interface KafkaConnectorLike {
  spec?: { pause?: boolean; state?: KafkaConnectorState };
}

/**
 * Desired state of a connector. `spec.state` wins over the deprecated
 * `spec.pause`, as it does in the operator. Defaults to `running`.
 */
export function getConnectorDesiredState(connector: KafkaConnectorLike): KafkaConnectorState {
  if (connector.spec?.state) return connector.spec.state;
  if (connector.spec?.pause) return 'paused';
  return 'running';
}

export interface KafkaUserLike {
  metadata: { name: string };
  spec?: { authentication?: { type?: string } };
  status?: { secret?: string };
}

/** Authentication types for which the User Operator creates a Secret. */
const TYPES_WITH_SECRET = ['tls', 'scram-sha-512'];

export function userHasCredentialsSecret(user: KafkaUserLike): boolean {
  return TYPES_WITH_SECRET.includes(user.spec?.authentication?.type ?? '');
}

/**
 * Name of the Secret holding the user's credentials. The operator reports it
 * in the status; it differs from the user name when the User Operator runs
 * with a secret prefix.
 */
export function userSecretName(user: KafkaUserLike): string {
  return user.status?.secret || user.metadata.name;
}
