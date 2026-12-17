import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import {
  mirrorMakerConnectors,
  mirrorMakerGroupId,
  mirrorMakerMirrors,
  mirrorMakerTarget,
  type Mirror,
  type MirrorCluster,
  type MirrorConnector,
  type MirrorMaker2Spec,
  type MirrorMaker2Status,
} from '../utils/mirrorMaker2';
import { readyConditionStatus } from '../utils/resourceHelpers';
import { StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaMirrorMaker2-reference
 */
export interface KafkaMirrorMaker2Interface extends KubeObjectInterface {
  spec: MirrorMaker2Spec;
  status?: StrimziStatus & MirrorMaker2Status;
}

/**
 * A Kafka Connect cluster that copies topics and consumer group offsets
 * from source Kafka clusters to a target one. The plugin only reads it.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaMirrorMaker2-reference
 */
export class KafkaMirrorMaker2 extends KubeObject<KafkaMirrorMaker2Interface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaMirrorMaker2';
  static apiName = 'kafkamirrormaker2s';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/mirrormaker2s/:namespace/:name';
  }

  get spec(): MirrorMaker2Spec {
    return this.jsonData.spec ?? {};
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

  /** Connect pods. `v1` requires the field; `v1beta2` defaults to 3. */
  get replicas(): number {
    return this.spec.replicas ?? 3;
  }

  get version(): string {
    return this.spec.version || 'N/A';
  }

  /** The Kafka cluster MirrorMaker 2 writes to. */
  get target(): MirrorCluster | undefined {
    return mirrorMakerTarget(this.jsonData);
  }

  get groupId(): string | undefined {
    return mirrorMakerGroupId(this.jsonData);
  }

  get mirrors(): Mirror[] {
    return mirrorMakerMirrors(this.jsonData);
  }

  /** Aliases of the source clusters, each once. */
  get sourceAliases(): string[] {
    return [...new Set(this.mirrors.map(mirror => mirror.source?.alias ?? '').filter(Boolean))];
  }

  /** Connectors as Kafka Connect reports them. */
  get connectors(): MirrorConnector[] {
    return mirrorMakerConnectors(this.jsonData);
  }

  /** REST endpoint of the Connect cluster. */
  get connectUrl(): string | undefined {
    return this.status.url;
  }
}
