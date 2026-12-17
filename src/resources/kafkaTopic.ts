import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import { isTopicManaged } from '../utils/topicForm';
import { readyConditionStatus } from '../utils/resourceHelpers';
import { CLUSTER_LABEL, StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaTopicSpec-reference
 */
export interface KafkaTopicSpec {
  partitions?: number;
  replicas?: number;
  config?: Record<string, unknown>;
  topicName?: string;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaTopicStatus-reference
 */
export interface KafkaTopicStatus extends StrimziStatus {
  /** Name of the topic in Kafka. */
  topicName?: string;
  topicId?: string;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaTopic-reference
 */
export interface KafkaTopicInterface extends KubeObjectInterface {
  /** Optional: an empty spec leaves partitions and replicas to the broker defaults. */
  spec?: KafkaTopicSpec;
  status?: KafkaTopicStatus;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaTopic-reference
 */
export class KafkaTopic extends KubeObject<KafkaTopicInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaTopic';
  static apiName = 'kafkatopics';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/topics/:namespace/:name';
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }

  get readyStatus(): string | undefined {
    return readyConditionStatus(this.jsonData);
  }

  /** True while reconciliation is paused: the operator then reports no Ready condition. */
  get reconciliationPaused(): boolean {
    return isReconciliationPaused(this.jsonData);
  }

  /** Undefined when the spec leaves it to the broker default. */
  get partitions(): number | undefined {
    return this.spec?.partitions;
  }

  /** Undefined when the spec leaves it to the broker default. */
  get replicas(): number | undefined {
    return this.spec?.replicas;
  }

  /** Kafka cluster the topic belongs to. */
  get kafkaClusterName(): string {
    return this.jsonData.metadata.labels?.[CLUSTER_LABEL] ?? '';
  }

  /**
   * False when the operator leaves the topic alone: deleting the resource
   * then keeps the topic in Kafka.
   */
  get managed(): boolean {
    return isTopicManaged(this.jsonData);
  }

  /** Name of the topic in Kafka, which can differ from the resource name. */
  get topicName(): string {
    return this.status?.topicName || this.spec?.topicName || this.jsonData.metadata.name;
  }
}
