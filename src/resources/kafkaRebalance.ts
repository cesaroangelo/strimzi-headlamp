import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import {
  isRebalanceTemplate,
  pendingRebalanceAction,
  rebalanceState,
  type RebalanceAction,
  type RebalanceState,
} from '../utils/rebalance';
import { CLUSTER_LABEL, StrimziStatus } from './common';

/**
 * Only the fields the plugin shows are typed.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaRebalanceSpec-reference
 */
export interface KafkaRebalanceSpec {
  /** `full` when empty. */
  mode?: 'full' | 'add-brokers' | 'remove-brokers' | 'remove-disks';
  brokers?: number[];
  goals?: string[];
  skipHardGoalCheck?: boolean;
  rebalanceDisk?: boolean;
  excludedTopics?: string;
  replicationThrottle?: number;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaRebalanceStatus-reference
 */
export interface KafkaRebalanceStatus extends StrimziStatus {
  sessionId?: string;
  /** Summary of the proposal, as Cruise Control returns it. */
  optimizationResult?: Record<string, unknown>;
  /** ConfigMap with the progress of a running rebalance. */
  progress?: { rebalanceProgressConfigMap?: string };
}

export interface KafkaRebalanceInterface extends KubeObjectInterface {
  spec?: KafkaRebalanceSpec;
  status?: KafkaRebalanceStatus;
}

/**
 * A request to Cruise Control to rebalance a Kafka cluster. The operator
 * asks for a proposal, and runs it once approved.
 * @see https://strimzi.io/docs/operators/latest/deploying.html#proc-generating-optimization-proposals-str
 */
export class KafkaRebalance extends KubeObject<KafkaRebalanceInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaRebalance';
  static apiName = 'kafkarebalances';
  static isNamespaced = true;

  /** Name of the page's route, registered in `index.tsx`. */
  static get detailsRoute() {
    return 'Kafka Rebalance';
  }

  get spec(): KafkaRebalanceSpec {
    return this.jsonData.spec ?? {};
  }

  get status(): KafkaRebalanceStatus {
    return this.jsonData.status ?? {};
  }

  get kafkaClusterName(): string {
    return this.jsonData.metadata.labels?.[CLUSTER_LABEL] ?? '';
  }

  get mode(): string {
    return this.spec.mode ?? 'full';
  }

  get brokers(): number[] {
    return this.spec.brokers ?? [];
  }

  /** State the operator reports, such as `ProposalReady`, or undefined before the first one. */
  get state(): RebalanceState | undefined {
    return rebalanceState(this.jsonData);
  }

  /** A template for automatic rebalancing. The operator never runs it. */
  get isTemplate(): boolean {
    return isRebalanceTemplate(this.jsonData);
  }

  /** Action sent with the annotation that the operator has not acted on yet. */
  get pendingAction(): RebalanceAction | undefined {
    return pendingRebalanceAction(this.jsonData);
  }
}
