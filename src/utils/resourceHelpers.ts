/**
 * Pure helpers behind the resource classes.
 *
 * They take plain objects, not KubeObject instances, so tests can call them
 * without loading the Headlamp SDK. The resource classes delegate to them.
 */

interface Condition {
  type: string;
  status: string;
  reason?: string;
  message?: string;
}

export interface WithConditions {
  status?: { conditions?: Condition[] };
}

/**
 * Status of the `Ready` condition: `'True'`, `'False'`, `'Unknown'`, or undefined.
 *
 * Most Strimzi operators report a failure, or a resource still being
 * created, as `NotReady: True` instead of `Ready: False`. Read it as `'False'`.
 */
export function readyConditionStatus(resource: WithConditions): string | undefined {
  const conditions = resource.status?.conditions ?? [];
  const ready = conditions.find(c => c.type === 'Ready');
  if (ready) return ready.status;
  return conditions.some(c => c.type === 'NotReady' && c.status === 'True') ? 'False' : undefined;
}

/** Why the resource is not ready, in the operator's words, or undefined. */
export function notReadyReason(resource: WithConditions): string | undefined {
  if (readyConditionStatus(resource) !== 'False') return undefined;
  const condition = resource.status?.conditions?.find(
    c =>
      (c.type === 'Ready' && c.status === 'False') || (c.type === 'NotReady' && c.status === 'True')
  );
  return condition?.message || condition?.reason || undefined;
}

/** Shown for a version the spec leaves out: the operator then uses its own default. */
export const OPERATOR_DEFAULT = 'Operator default';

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
  return kafka.spec?.kafka?.version || kafka.status?.kafkaVersion || OPERATOR_DEFAULT;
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

interface EntityOperatorLike {
  watchedNamespace?: unknown;
}

/** What the warnings below read from a Kafka cluster. */
export interface KafkaOperatorsLike {
  metadata: { name: string; namespace?: string };
  spec?: {
    kafka?: { authorization?: { type?: string; [key: string]: unknown } };
    entityOperator?: { topicOperator?: EntityOperatorLike; userOperator?: EntityOperatorLike };
  };
}

/**
 * The namespace an operator watches, when it is not the Kafka cluster's own.
 * The forms create topics and users next to the Kafka cluster, where such an
 * operator never sees them.
 */
function watchesElsewhere(kafka: KafkaOperatorsLike, operator: EntityOperatorLike) {
  const watched = operator.watchedNamespace;
  return typeof watched === 'string' && watched !== '' && watched !== kafka.metadata.namespace
    ? watched
    : undefined;
}

/** Why topics of this Kafka cluster would never be ready, or undefined. */
export function topicTargetWarning(kafka: KafkaOperatorsLike): string | undefined {
  const name = kafka.metadata.name;
  const operator = kafka.spec?.entityOperator?.topicOperator;
  if (!operator) {
    return `Kafka cluster "${name}" runs no Topic Operator, so its topics are not created in Kafka.`;
  }
  const watched = watchesElsewhere(kafka, operator);
  if (watched) {
    return `The Topic Operator of Kafka cluster "${name}" watches namespace "${watched}", so it ignores topics in "${kafka.metadata.namespace}".`;
  }
  return undefined;
}

/**
 * Whether the Kafka cluster's authorizer takes ACL rules from the User
 * Operator. Keycloak and custom authorization do only when set to.
 */
function managesAcls(authorization: { type?: string; [key: string]: unknown }): boolean {
  switch (authorization.type) {
    case 'simple':
      return true;
    case 'keycloak':
      return authorization.delegateToKafkaAcls === true;
    case 'custom':
      return authorization.supportsAdminApi === true;
    default:
      return false;
  }
}

/**
 * Why users of this Kafka cluster would never be ready, or undefined. Pass
 * whether the user has `simple` authorization: the User Operator rejects it
 * when the Kafka cluster has no authorization, even with no ACL rules.
 */
export function userTargetWarning(
  kafka: KafkaOperatorsLike,
  simpleAuthorization: boolean
): string | undefined {
  const name = kafka.metadata.name;
  const operator = kafka.spec?.entityOperator?.userOperator;
  if (!operator) {
    return `Kafka cluster "${name}" runs no User Operator, so its users get no credentials, ACL rules or quotas.`;
  }
  const watched = watchesElsewhere(kafka, operator);
  if (watched) {
    return `The User Operator of Kafka cluster "${name}" watches namespace "${watched}", so it ignores users in "${kafka.metadata.namespace}".`;
  }
  const authorization = kafka.spec?.kafka?.authorization;
  if (simpleAuthorization && !authorization) {
    return `Kafka cluster "${name}" has no authorization, so the User Operator rejects ACL rules. Choose None, or enable authorization on the cluster.`;
  }
  if (simpleAuthorization && authorization && !managesAcls(authorization)) {
    return `Kafka cluster "${name}" uses ${authorization.type ?? 'its own'} authorization, which does not take ACL rules from the User Operator, so it rejects them. Choose None.`;
  }
  return undefined;
}
