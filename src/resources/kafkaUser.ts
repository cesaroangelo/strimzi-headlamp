import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import {
  readyConditionStatus,
  userHasCredentialsSecret,
  userSecretName,
} from '../utils/resourceHelpers';
import { CLUSTER_LABEL, StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUserSpec-reference
 */
export interface KafkaUserSpec {
  /** Optional: a user without it only gets ACLs and quotas. */
  authentication?: {
    type: string;
  };
  authorization?: {
    type: string;
    acls?: Array<{
      /** ACL rule type: allow or deny. Default is allow. */
      type?: 'allow' | 'deny';
      resource: {
        type: string;
        name?: string;
        patternType?: string;
      };
      operations?: string[];
      /** Single operation: the older form, only in `v1beta2`. */
      operation?: string;
      host?: string;
    }>;
  };
  quotas?: {
    producerByteRate?: number;
    consumerByteRate?: number;
    requestPercentage?: number;
    controllerMutationRate?: number;
  };
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUserStatus-reference
 */
export interface KafkaUserStatus extends StrimziStatus {
  /** Name of the user in Kafka. */
  username?: string;
  /** Name of the Secret with the user's credentials. */
  secret?: string;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUser-reference
 */
export interface KafkaUserInterface extends KubeObjectInterface {
  spec: KafkaUserSpec;
  status?: KafkaUserStatus;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUser-reference
 */
export class KafkaUser extends KubeObject<KafkaUserInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaUser';
  static apiName = 'kafkausers';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/users/:namespace/:name';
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

  get authenticationType(): string {
    return this.spec?.authentication?.type ?? '';
  }

  /** Kafka cluster the user belongs to. */
  get kafkaClusterName(): string {
    return this.jsonData.metadata.labels?.[CLUSTER_LABEL] ?? '';
  }

  /** True if the User Operator creates a Secret for this user. */
  get hasCredentialsSecret(): boolean {
    return userHasCredentialsSecret(this.jsonData);
  }

  /** Name of the Secret with the user's credentials. */
  get secretName(): string {
    return userSecretName(this.jsonData);
  }

  get authorizationType(): string {
    return this.spec?.authorization?.type ?? 'None';
  }
}
