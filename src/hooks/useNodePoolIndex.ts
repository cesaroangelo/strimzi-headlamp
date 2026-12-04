import React from 'react';
import { KafkaNodePool, type KafkaNodePoolInterface } from '../resources';
import { indexNodePools, kafkaClusterKey } from '../utils/nodePools';

/** Where to read node pools. Leave out to read them wherever the user looks. */
export interface NodePoolQuery {
  cluster?: string;
  namespace?: string;
}

/**
 * Returns a lookup from a Kafka cluster to its node pools. Empty while
 * loading, or when the user may not list node pools; a Kafka cluster then
 * falls back to the replicas in its own spec.
 */
export function useNodePoolIndex(
  query: NodePoolQuery = {}
): (kafka: {
  cluster: string;
  metadata: { namespace?: string; name: string };
}) => KafkaNodePoolInterface[] {
  const { items } = KafkaNodePool.useList(query);
  const index = React.useMemo(() => indexNodePools(items ?? []), [items]);
  return React.useCallback(
    kafka =>
      index.get(kafkaClusterKey(kafka.cluster, kafka.metadata.namespace, kafka.metadata.name)) ??
      [],
    [index]
  );
}
