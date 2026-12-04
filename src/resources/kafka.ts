import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import {
  formatKafkaNodes,
  getClusterMode,
  getKafkaVersion,
  readyConditionStatus,
  summariseKafkaNodes,
} from '../utils/resourceHelpers';
import { StrimziStatus } from './common';
import type { KafkaNodePoolInterface } from './kafkaNodePool';

/**
 * Kafka custom resource spec. Doc also defines clusterCa, clientsCa, cruiseControl,
 * kafkaExporter, maintenanceTimeWindows; we type only the fields used by the plugin.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaSpec-reference
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaClusterSpec-reference
 */
export interface KafkaSpec {
  kafka: {
    version?: string;
    /** Empty when the cluster uses node pools. */
    replicas?: number;
    listeners: Array<{
      name: string;
      port: number;
      type: string;
      tls: boolean;
    }>;
    config?: Record<string, unknown>;
    /** Empty when the cluster uses node pools. */
    storage?: {
      type: string;
      size?: string;
      deleteClaim?: boolean;
    };
    metadataVersion?: string;
    /** Without it, Kafka has no ACLs and the User Operator rejects users with ACL rules. */
    authorization?: { type: string; [key: string]: unknown };
  };
  zookeeper?: {
    replicas: number;
    storage: {
      type: string;
      size?: string;
      deleteClaim?: boolean;
    };
  };
  entityOperator?: {
    topicOperator?: Record<string, unknown>;
    userOperator?: Record<string, unknown>;
  };
  /** Present when the operator runs Cruise Control for the cluster. */
  cruiseControl?: Record<string, unknown>;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaStatus-reference
 */
export interface KafkaStatus extends StrimziStatus {
  /** Kafka version the cluster runs. */
  kafkaVersion?: string;
  kafkaMetadataVersion?: string;
  /** Node pools the cluster uses. */
  kafkaNodePools?: Array<{ name: string }>;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Kafka-reference
 */
export interface KafkaInterface extends KubeObjectInterface {
  spec: KafkaSpec;
  status?: KafkaStatus;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Kafka-reference
 */
export class Kafka extends KubeObject<KafkaInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'Kafka';
  static apiName = 'kafkas';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/kafkas/:namespace/:name';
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

  /** True while the operator ignores the cluster: no changes, restarts or certificate renewals. */
  get reconciliationPaused(): boolean {
    return isReconciliationPaused(this.jsonData);
  }

  /** Cruise Control runs for the cluster, so it can be rebalanced. */
  get hasCruiseControl(): boolean {
    return Boolean(this.spec?.cruiseControl);
  }

  get clusterMode(): 'KRaft' | 'ZooKeeper' {
    return getClusterMode(this.jsonData);
  }

  get kafkaVersion(): string {
    return getKafkaVersion(this.jsonData);
  }

  get zookeeperReplicas(): number | undefined {
    return this.spec?.zookeeper?.replicas;
  }

  /**
   * Text for the Replicas column. Pass the cluster's node pools: with node
   * pools the replicas are on them, not on the Kafka resource.
   */
  replicasDisplay(pools: KafkaNodePoolInterface[] = []): string {
    return formatKafkaNodes(summariseKafkaNodes(this.jsonData, pools));
  }
}
