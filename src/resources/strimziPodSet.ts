import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-StrimziPodSetSpec-reference
 */
export interface StrimziPodSetSpec {
  selector: { matchLabels: Record<string, string> };
  pods: Array<{ name: string; [key: string]: unknown }>;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-StrimziPodSet-reference
 */
export interface StrimziPodSetInterface extends KubeObjectInterface {
  spec: StrimziPodSetSpec;
  status?: StrimziStatus & {
    pods?: number;
    readyPods?: number;
    currentPods?: number;
  };
}

/**
 * The set of pods the operator runs for a node pool. Created and owned by
 * the operator, so the plugin only reads it.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-StrimziPodSet-reference
 */
export class StrimziPodSet extends KubeObject<StrimziPodSetInterface> {
  static apiVersion = ['core.strimzi.io/v1', 'core.strimzi.io/v1beta2'];
  static kind = 'StrimziPodSet';
  static apiName = 'strimzipodsets';
  static isNamespaced = true;

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }
}
