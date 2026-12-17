/**
 * Form logic for creating and editing a KafkaTopic, kept apart from the
 * dialog so it can be tested on its own.
 */
import type { NewResource } from './strimziApi';
import { onlyErrors, validateInteger, validateResourceName } from './validation';

/** Kafka limits topic names to 249 characters. */
const TOPIC_NAME_MAX = 249;

export const COMPRESSION_TYPES = ['gzip', 'snappy', 'lz4', 'zstd', 'uncompressed', 'producer'];

/** Topic config keys the form edits. Other keys are left as they are. */
const CONFIG_KEYS = {
  retentionMs: 'retention.ms',
  compressionType: 'compression.type',
  minInSyncReplicas: 'min.insync.replicas',
} as const;

/**
 * Form state. Numbers are kept as typed, so a field can be empty: an empty
 * field means "not set", and Kafka then uses the broker default.
 */
export interface TopicFormData {
  name: string;
  /** Kubernetes cluster to create the topic on. */
  k8sCluster: string;
  namespace: string;
  /** Kafka cluster (`strimzi.io/cluster` label). */
  cluster: string;
  partitions: string;
  replicas: string;
  retentionMs: string;
  compressionType: string;
  minInSyncReplicas: string;
}

export type TopicFormErrors = Partial<Record<keyof TopicFormData, string>>;

/** The parts of a KafkaTopic the form reads. */
export interface TopicLike {
  metadata: {
    name: string;
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec?: {
    partitions?: number;
    replicas?: number;
    config?: Record<string, unknown>;
  };
}

/**
 * False when the operator leaves the topic alone: a change to the resource
 * then never reaches Kafka, and deleting it keeps the topic in Kafka.
 */
export function isTopicManaged(topic: TopicLike): boolean {
  return topic.metadata.annotations?.['strimzi.io/managed'] !== 'false';
}

export function emptyTopicForm(target: Partial<TopicFormData> = {}): TopicFormData {
  return {
    name: '',
    k8sCluster: '',
    namespace: '',
    cluster: '',
    partitions: '',
    replicas: '',
    retentionMs: '',
    compressionType: '',
    minInSyncReplicas: '',
    ...target,
  };
}

const text = (value: unknown): string =>
  value === undefined || value === null ? '' : String(value);

/** Fills the form from an existing topic. Fields the topic does not set stay empty. */
export function topicToForm(topic: TopicLike, k8sCluster = ''): TopicFormData {
  const config = topic.spec?.config ?? {};
  return {
    name: topic.metadata.name,
    k8sCluster,
    namespace: topic.metadata.namespace ?? '',
    cluster: topic.metadata.labels?.['strimzi.io/cluster'] ?? '',
    partitions: text(topic.spec?.partitions),
    replicas: text(topic.spec?.replicas),
    retentionMs: text(config[CONFIG_KEYS.retentionMs]),
    compressionType: text(config[CONFIG_KEYS.compressionType]),
    minInSyncReplicas: text(config[CONFIG_KEYS.minInSyncReplicas]),
  };
}

/**
 * Validates the form. Pass `original` when editing: Kafka cannot remove
 * partitions, and a value the topic already sets cannot be cleared.
 */
export function validateTopicForm(form: TopicFormData, original?: TopicLike): TopicFormErrors {
  const currentPartitions = original?.spec?.partitions;
  const currentReplicas = original?.spec?.replicas;
  const replicas = form.replicas.trim() === '' ? undefined : Number(form.replicas);

  let partitions = validateInteger(form.partitions, {
    min: 1,
    required: currentPartitions !== undefined,
  });
  if (
    !partitions &&
    currentPartitions !== undefined &&
    Number(form.partitions) < currentPartitions
  ) {
    partitions = `Kafka cannot remove partitions. Keep at least ${currentPartitions}`;
  }

  return onlyErrors<keyof TopicFormData>({
    // Name, namespace and cluster cannot change after creation.
    name: original ? undefined : validateResourceName(form.name, TOPIC_NAME_MAX),
    namespace: original || form.namespace ? undefined : 'Required',
    cluster: original || form.cluster ? undefined : 'Required',
    partitions,
    replicas: validateInteger(form.replicas, { min: 1, required: currentReplicas !== undefined }),
    // -1 keeps messages forever.
    retentionMs: validateInteger(form.retentionMs, { min: -1 }),
    minInSyncReplicas: validateInteger(form.minInSyncReplicas, {
      min: 1,
      max: Number.isInteger(replicas) ? replicas : undefined,
    }),
  });
}

/** Number typed in a field, or undefined when the field is empty. */
function numberOrUndefined(value: string): number | undefined {
  return value.trim() === '' ? undefined : Number(value);
}

function formConfig(form: TopicFormData): Record<string, string | number | undefined> {
  return {
    [CONFIG_KEYS.retentionMs]: numberOrUndefined(form.retentionMs),
    [CONFIG_KEYS.compressionType]: form.compressionType || undefined,
    [CONFIG_KEYS.minInSyncReplicas]: numberOrUndefined(form.minInSyncReplicas),
  };
}

/** Builds the KafkaTopic to create. Empty fields are left out. */
export function buildTopicResource(form: TopicFormData): NewResource {
  const spec: Record<string, unknown> = {};
  const partitions = numberOrUndefined(form.partitions);
  const replicas = numberOrUndefined(form.replicas);
  if (partitions !== undefined) spec.partitions = partitions;
  if (replicas !== undefined) spec.replicas = replicas;

  const config = Object.fromEntries(
    Object.entries(formConfig(form)).filter(([, value]) => value !== undefined)
  );
  if (Object.keys(config).length > 0) spec.config = config;

  return {
    kind: 'KafkaTopic',
    metadata: {
      name: form.name,
      namespace: form.namespace,
      labels: { 'strimzi.io/cluster': form.cluster },
    },
    spec,
  };
}

export interface TopicPatch {
  spec: {
    partitions?: number;
    replicas?: number;
    config?: Record<string, string | number | null>;
  };
}

/**
 * Builds a JSON merge patch with only the fields the user changed, so
 * anything else on the topic stays untouched. A cleared config field becomes
 * `null`, which removes the key. Returns null when nothing changed.
 */
export function buildTopicPatch(original: TopicLike, form: TopicFormData): TopicPatch | null {
  const before = topicToForm(original);
  const spec: TopicPatch['spec'] = {};

  if (form.partitions.trim() !== before.partitions) {
    spec.partitions = numberOrUndefined(form.partitions);
  }
  if (form.replicas.trim() !== before.replicas) {
    spec.replicas = numberOrUndefined(form.replicas);
  }

  const config: Record<string, string | number | null> = {};
  const after = formConfig(form);
  (Object.keys(CONFIG_KEYS) as Array<keyof typeof CONFIG_KEYS>).forEach(field => {
    if (form[field].trim() === before[field]) return;
    config[CONFIG_KEYS[field]] = after[CONFIG_KEYS[field]] ?? null;
  });
  if (Object.keys(config).length > 0) spec.config = config;

  return Object.keys(spec).length > 0 ? { spec } : null;
}
