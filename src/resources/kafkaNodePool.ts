import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { readyConditionStatus } from '../utils/resourceHelpers';
import { StrimziStatus } from './common';

/**
 * Only the fields the plugin shows are typed. Roles are `broker`,
 * `controller`, or both.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePoolSpec-reference
 */
export interface KafkaNodePoolSpec {
  replicas: number;
  roles: string[];
  storage?: { type: string; size?: string };
  resources?: { requests?: Record<string, string>; limits?: Record<string, string> };
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePool-reference
 */
export interface KafkaNodePoolInterface extends KubeObjectInterface {
  spec: KafkaNodePoolSpec;
  status?: StrimziStatus & { nodeIds?: number[] };
}

/**
 * A group of Kafka nodes with the same roles and configuration. Linked to
 * its Kafka cluster by the `strimzi.io/cluster` label.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePool-reference
 */
export class KafkaNodePool extends KubeObject<KafkaNodePoolInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaNodePool';
  static apiName = 'kafkanodepools';
  static isNamespaced = true;

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }

  get readyStatus(): string | undefined {
    return readyConditionStatus(this.jsonData);
  }
}
