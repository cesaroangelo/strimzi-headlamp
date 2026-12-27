/**
 * Restarting connectors and their tasks.
 *
 * Strimzi restarts a connector or a task when it finds an annotation on the
 * KafkaConnector, and removes the annotation once it has acted on it.
 * @see https://strimzi.io/docs/operators/latest/deploying.html#proc-manual-restart-connector-str
 */

export const RESTART_ANNOTATION = 'strimzi.io/restart';
export const RESTART_TASK_ANNOTATION = 'strimzi.io/restart-task';

interface Annotated {
  metadata: { annotations?: Record<string, string> };
}

export interface ConnectorTask {
  id?: number;
  state?: string;
  worker_id?: string;
  /** Stack trace Kafka Connect reports for a failed task. */
  trace?: string;
}

/** Merge patch that asks the operator to restart the connector. */
export function restartConnectorPatch() {
  return { metadata: { annotations: { [RESTART_ANNOTATION]: 'true' } } };
}

/** Merge patch that asks the operator to restart one task of the connector. */
export function restartTaskPatch(taskId: number) {
  return { metadata: { annotations: { [RESTART_TASK_ANNOTATION]: String(taskId) } } };
}

/**
 * True while the operator has not yet acted on a connector restart request.
 * The operator reads the value as Java's parseBoolean does: "true" in any case.
 */
export function isRestartRequested(connector: Annotated): boolean {
  return connector.metadata.annotations?.[RESTART_ANNOTATION]?.toLowerCase() === 'true';
}

/** Id of the task whose restart is still pending, or undefined. */
export function taskRestartRequested(connector: Annotated): number | undefined {
  const value = connector.metadata.annotations?.[RESTART_TASK_ANNOTATION];
  if (value === undefined || !/^\d+$/.test(value)) return undefined;
  return Number(value);
}

/** Chip colour for a state reported by Kafka Connect. */
export function runtimeStateColor(
  state: string | undefined
): 'success' | 'error' | 'warning' | 'default' {
  switch (state?.toUpperCase()) {
    case 'RUNNING':
      return 'success';
    case 'FAILED':
      return 'error';
    case 'PAUSED':
    case 'RESTARTING':
    case 'UNASSIGNED':
      return 'warning';
    default:
      return 'default';
  }
}

/** Number of failed tasks. */
export function countFailedTasks(tasks: ConnectorTask[] | undefined): number {
  return (tasks ?? []).filter(task => task.state?.toUpperCase() === 'FAILED').length;
}

/** A connector type as a short label: `Source` or `Sink`. */
export function connectorTypeName(type: string | undefined): string {
  if (type?.toLowerCase() === 'source') return 'Source';
  if (type?.toLowerCase() === 'sink') return 'Sink';
  return '-';
}

/** What a connector type means for Kafka: a source writes to it, a sink reads from it. */
export function connectorTypeMeaning(type: string | undefined): string {
  if (type?.toLowerCase() === 'source') return 'Source: writes to Kafka';
  if (type?.toLowerCase() === 'sink') return 'Sink: reads from Kafka';
  return 'Not reported yet';
}

/** A Java class name without its package. */
export function simpleClassName(className: string): string {
  return className.slice(className.lastIndexOf('.') + 1);
}
