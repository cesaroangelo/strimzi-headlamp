import React from 'react';
import type { KafkaConnectorState } from '../../resources/kafkaConnector';
import { runtimeStateColor } from '../../utils/connectorActions';
import { StatusChip, type StatusColor } from '../StatusChip';

const DESIRED_COLORS: Record<KafkaConnectorState, StatusColor> = {
  running: 'success',
  paused: 'warning',
  stopped: 'default',
};

/** `running` or `RUNNING` as `Running`. */
const label = (state: string) => state.charAt(0).toUpperCase() + state.slice(1).toLowerCase();

/** Chip for the state the spec asks for. */
export function DesiredStateChip({ state }: { state: KafkaConnectorState }) {
  return <StatusChip label={label(state)} color={DESIRED_COLORS[state]} size="small" />;
}

/** Chip for a state reported by Kafka Connect. */
export function RuntimeStateChip({ state }: { state: string | undefined }) {
  if (!state) return <>-</>;
  return <StatusChip label={label(state)} color={runtimeStateColor(state)} size="small" outlined />;
}

/** Chip for the number of failed tasks or connectors. Nothing when none failed. */
export function FailedChip({ count }: { count: number }) {
  if (count === 0) return null;
  return <StatusChip label={`${count} failed`} color="error" size="small" outlined />;
}
