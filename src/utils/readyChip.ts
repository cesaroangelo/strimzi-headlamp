import { isReconciliationPaused } from './clusterActions';
import { notReadyReason, readyConditionStatus, type WithConditions } from './resourceHelpers';

export interface ReadyChipProps {
  label: 'Ready' | 'Not ready' | 'Unknown' | 'Paused';
  color: 'success' | 'warning' | 'default';
}

/** What the status needs from a resource: every Strimzi one fits. */
export type ReadyLike = WithConditions & { metadata: { annotations?: Record<string, string> } };

/**
 * Label and colour for the status of a `Ready` condition. The literal
 * `'Unknown'` reads as a missing condition, not as "Not ready".
 */
export function readyChipProps(status: string | undefined): ReadyChipProps {
  if (status === 'True') return { label: 'Ready', color: 'success' };
  if (status === undefined || status === 'Unknown') return { label: 'Unknown', color: 'default' };
  return { label: 'Not ready', color: 'warning' };
}

/**
 * Label and colour for the status of a resource, and why it is not ready.
 * Paused wins over the condition: while reconciliation is paused the operator
 * drops the `Ready` condition, which would otherwise read as Unknown.
 */
export function resourceStatus(resource: ReadyLike): ReadyChipProps & { reason?: string } {
  if (isReconciliationPaused(resource)) return { label: 'Paused', color: 'warning' };
  return {
    ...readyChipProps(readyConditionStatus(resource)),
    reason: notReadyReason(resource),
  };
}
