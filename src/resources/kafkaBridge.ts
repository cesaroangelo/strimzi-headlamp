import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import { readyConditionStatus } from '../utils/resourceHelpers';
import { StrimziStatus } from './common';

/**
 * Only the fields the plugin shows are typed.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaBridgeSpec-reference
 */
export interface KafkaBridgeSpec {
  /** Required in `v1`; `v1beta2` defaults to 1. */
  replicas?: number;
  bootstrapServers: string;
  http?: {
    /** 8080 when left out. */
    port?: number;
    cors?: { allowedOrigins?: string[]; allowedMethods?: string[] };
  };
  producer?: { enabled?: boolean };
  consumer?: { enabled?: boolean; timeoutSeconds?: number };
  authentication?: { type: string };
  tls?: { trustedCertificates?: unknown[] };
}

export interface KafkaBridgeInterface extends KubeObjectInterface {
  spec: KafkaBridgeSpec;
  status?: StrimziStatus & { url?: string; replicas?: number };
}

/**
 * An HTTP server that lets clients produce to and consume from Kafka over
 * REST. The plugin only reads it.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaBridge-reference
 */
export class KafkaBridge extends KubeObject<KafkaBridgeInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaBridge';
  static apiName = 'kafkabridges';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/bridges/:namespace/:name';
  }

  get spec(): KafkaBridgeSpec {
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

  /** Bridge pods. `v1` requires the field; `v1beta2` defaults to 1. */
  get replicas(): number {
    return this.spec?.replicas ?? 1;
  }

  get bootstrapServers(): string {
    return this.spec?.bootstrapServers ?? '';
  }

  /** Where clients reach the Bridge, as the operator reports it. */
  get url(): string | undefined {
    return this.status.url;
  }

  get httpPort(): number {
    return this.spec?.http?.port ?? 8080;
  }

  /** Producing and consuming can each be turned off; both are on by default. */
  get producerEnabled(): boolean {
    return this.spec?.producer?.enabled !== false;
  }

  get consumerEnabled(): boolean {
    return this.spec?.consumer?.enabled !== false;
  }

  get authenticationType(): string {
    return this.spec?.authentication?.type ?? '';
  }
}
