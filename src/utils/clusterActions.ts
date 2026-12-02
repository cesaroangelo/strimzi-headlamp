/**
 * Rolling restarts and paused reconciliation of a Kafka cluster.
 *
 * Both work through annotations. The operator restarts a pod that carries
 * the rolling update annotation at its next reconciliation, then removes the
 * annotation. It ignores a custom resource whose pause annotation is "true".
 * @see https://strimzi.io/docs/operators/latest/deploying.html#assembly-rolling-updates-str
 * @see https://strimzi.io/docs/operators/latest/deploying.html#proc-pausing-reconciliation-str
 */

export const ROLLING_UPDATE_ANNOTATION = 'strimzi.io/manual-rolling-update';
export const PAUSE_ANNOTATION = 'strimzi.io/pause-reconciliation';

interface Annotated {
  metadata: { annotations?: Record<string, string> };
}

/** The operator reads these annotations with Java's parseBoolean: "true" in any case. */
function annotationIsTrue(resource: Annotated, key: string): boolean {
  return resource.metadata.annotations?.[key]?.toLowerCase() === 'true';
}

/** Merge patch that asks the operator to restart a pod. */
export function rollingUpdatePatch() {
  return { metadata: { annotations: { [ROLLING_UPDATE_ANNOTATION]: 'true' } } };
}

/** True while the operator has not yet restarted the pod. */
export function isRollingUpdateRequested(pod: Annotated): boolean {
  return annotationIsTrue(pod, ROLLING_UPDATE_ANNOTATION);
}

/** Pods whose restart has not been requested yet. */
export function podsToRestart<T extends Annotated>(pods: T[] | null | undefined): T[] {
  return (pods ?? []).filter(pod => !isRollingUpdateRequested(pod));
}

/**
 * Merge patch that pauses or resumes reconciliation. Resuming removes the
 * annotation, so the resource looks as if it had never been paused.
 */
export function pauseReconciliationPatch(paused: boolean) {
  return { metadata: { annotations: { [PAUSE_ANNOTATION]: paused ? 'true' : null } } };
}

export function isReconciliationPaused(resource: Annotated): boolean {
  return annotationIsTrue(resource, PAUSE_ANNOTATION);
}
