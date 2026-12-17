import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { isReconciliationPaused } from '../utils/clusterActions';
import {
  getConnectorDesiredState,
  readyConditionStatus,
  type KafkaConnectorState,
} from '../utils/resourceHelpers';
import {
  countFailedTasks,
  isRestartRequested,
  taskRestartRequested,
  type ConnectorTask,
} from '../utils/connectorActions';
import { CLUSTER_LABEL, StrimziStatus } from './common';

export type { KafkaConnectorState };

/**
 * KafkaConnector custom resource spec. Only the fields rendered by the
 * plugin are typed; the rest of the connector configuration is passed
 * through as `config`.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaConnectorSpec-reference
 */
export interface KafkaConnectorSpec {
  /** Connector class (e.g. `org.apache.kafka.connect.file.FileStreamSourceConnector`). */
  class: string;
  /** Maximum number of tasks the connector may run. */
  tasksMax?: number;
  /** Connector configuration passed to Connect (key/value pairs). */
  config?: Record<string, unknown>;
  /** Deprecated boolean pause flag; prefer `state`. */
  pause?: boolean;
  /** Desired runtime state of the connector. */
  state?: KafkaConnectorState;
  /** Auto-restart configuration. */
  autoRestart?: {
    enabled?: boolean;
    maxRestarts?: number;
  };
}

/**
 * Strimzi enriches the connector status with the Kafka Connect REST
 * representation (state, worker_id, tasks, …) under `connectorStatus`.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaConnectorStatus-reference
 */
export interface KafkaConnectorStatus extends StrimziStatus {
  /** Effective tasksMax reported by the operator. */
  tasksMax?: number;
  /** Topics the connector is consuming from / producing to. */
  topics?: string[];
  /** Snapshot of the Connect REST API status for the connector. */
  connectorStatus?: {
    name?: string;
    type?: string;
    connector?: { state?: string; worker_id?: string; trace?: string };
    tasks?: ConnectorTask[];
  };
  /** Auto-restart counters reported by the operator. */
  autoRestart?: {
    count?: number;
    connectorName?: string;
    lastRestartTimestamp?: string;
  };
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaConnector-reference
 */
export interface KafkaConnectorInterface extends KubeObjectInterface {
  spec: KafkaConnectorSpec;
  status?: KafkaConnectorStatus;
}

/**
 * KafkaConnector KubeObject — represents a single connector running
 * inside a `KafkaConnect` cluster. Linked to its Connect cluster via the
 * `strimzi.io/cluster` label.
 *
 * `desiredState` reflects what the user has requested in `spec`;
 * `runtimeState` reflects what the Connect REST API currently reports.
 * They can disagree briefly during a reconcile.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaConnector-reference
 */
export class KafkaConnector extends KubeObject<KafkaConnectorInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaConnector';
  static apiName = 'kafkaconnectors';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/connectors/:namespace/:name';
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }

  /** Status of the `Ready` condition reported by the Strimzi operator. */
  get readyStatus(): string | undefined {
    return readyConditionStatus(this.jsonData);
  }

  /** True while reconciliation is paused: the operator then reports no Ready condition. */
  get reconciliationPaused(): boolean {
    return isReconciliationPaused(this.jsonData);
  }

  /** Connector class from the spec. */
  get connectorClass(): string {
    return this.spec?.class ?? '';
  }

  /** Connect cluster this connector targets, taken from the `strimzi.io/cluster` label. */
  get connectClusterName(): string {
    return this.jsonData?.metadata?.labels?.[CLUSTER_LABEL] ?? '';
  }

  /**
   * Desired state from the spec, normalised to a `KafkaConnectorState`.
   * `spec.pause` only exists in v1beta2; v1 resources never carry it.
   */
  get desiredState(): KafkaConnectorState {
    return getConnectorDesiredState(this.jsonData);
  }

  /**
   * `source`, which writes to Kafka, or `sink`, which reads from it, as Kafka
   * Connect reports it. Undefined before the first report.
   */
  get connectorType(): string | undefined {
    return this.status?.connectorStatus?.type?.toLowerCase();
  }

  /** Runtime state from `status.connectorStatus.connector.state`, lowercased. */
  get runtimeState(): string | undefined {
    return this.status?.connectorStatus?.connector?.state?.toLowerCase();
  }

  /** Tasks as Kafka Connect reports them. */
  get tasks(): ConnectorTask[] {
    return this.status?.connectorStatus?.tasks ?? [];
  }

  /** Number of tasks in the FAILED state. */
  get failedTaskCount(): number {
    return countFailedTasks(this.tasks);
  }

  /** True while the operator has not yet acted on a restart request. */
  get restartRequested(): boolean {
    return isRestartRequested(this.jsonData);
  }

  /** Id of the task whose restart is still pending, or undefined. */
  get taskRestartRequested(): number | undefined {
    return taskRestartRequested(this.jsonData);
  }

  /** Effective max tasks (status if reported by operator, else spec). */
  get tasksMax(): number | undefined {
    return this.status?.tasksMax ?? this.spec?.tasksMax;
  }
}
