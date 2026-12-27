import React from 'react';
import type { KafkaRebalance } from '../../resources/kafkaRebalance';
import { failureMessage, stateChip } from '../../utils/rebalance';
import { StatusChip } from '../StatusChip';

/** State of a KafkaRebalance, with the operator's message on hover when it failed. */
export function StateChip({ rebalance }: { rebalance: KafkaRebalance }) {
  const { label, color } = stateChip(rebalance.state, rebalance.isTemplate);
  return <StatusChip label={label} color={color} tooltip={failureMessage(rebalance.jsonData)} />;
}
