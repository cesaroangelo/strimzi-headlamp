import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { strimziSource } from './mapView';

// Two Kubernetes clusters, each with a Kafka cluster and a Connect cluster
// of the same names in the same namespace: the case in which matching by
// name alone links a resource to the wrong cluster.
const state = vi.hoisted(() => {
  const resource = (
    kind: string,
    name: string,
    cluster: string,
    labels?: Record<string, string>
  ) => ({
    kind,
    cluster,
    metadata: { uid: `${kind}-${name}-${cluster}`, name, namespace: 'prod', labels },
  });
  const owned = { 'strimzi.io/cluster': 'main' };
  const both = (kind: string, name: string, labels?: Record<string, string>) => [
    resource(kind, name, 'east', labels),
    resource(kind, name, 'west', labels),
  ];
  return {
    Kafka: both('Kafka', 'main'),
    KafkaNodePool: both('KafkaNodePool', 'brokers', owned),
    KafkaTopic: both('KafkaTopic', 'orders', owned),
    KafkaUser: both('KafkaUser', 'alice', owned),
    KafkaConnect: both('KafkaConnect', 'main'),
    KafkaConnector: both('KafkaConnector', 'sink', owned),
    KafkaRebalance: both('KafkaRebalance', 'rb', owned),
  };
});

vi.mock('./resources/kafka', () => ({ Kafka: { useList: () => [state.Kafka, null] } }));
vi.mock('./resources/kafkaNodePool', () => ({
  KafkaNodePool: { useList: () => [state.KafkaNodePool, null] },
}));
vi.mock('./resources/kafkaTopic', () => ({
  KafkaTopic: { useList: () => [state.KafkaTopic, null] },
}));
vi.mock('./resources/kafkaUser', () => ({ KafkaUser: { useList: () => [state.KafkaUser, null] } }));
vi.mock('./resources/kafkaConnect', () => ({
  KafkaConnect: { useList: () => [state.KafkaConnect, null] },
}));
vi.mock('./resources/kafkaConnector', () => ({
  KafkaConnector: { useList: () => [state.KafkaConnector, null] },
}));

vi.mock('./resources/kafkaRebalance', () => ({
  KafkaRebalance: { useList: () => [state.KafkaRebalance, null] },
}));

vi.mock('./components/rebalances/Detail', () => ({ KafkaRebalanceDetail: () => null }));
vi.mock('./components/kafkas/Detail', () => ({ KafkaDetail: () => null }));
vi.mock('./components/nodepools/Detail', () => ({ KafkaNodePoolDetail: () => null }));
vi.mock('./components/topics/Detail', () => ({ KafkaTopicDetail: () => null }));
vi.mock('./components/users/Detail', () => ({ KafkaUserDetail: () => null }));
vi.mock('./components/connects/Detail', () => ({ KafkaConnectDetail: () => null }));
vi.mock('./components/connectors/Detail', () => ({ KafkaConnectorDetail: () => null }));

interface Edge {
  source: string;
  target: string;
}

function edgesOf(id: string): Edge[] {
  const source = strimziSource.sources.find(s => s.id === id);
  if (!source) throw new Error(`no map source ${id}`);
  const { result } = renderHook(() => source.useData());
  return (result.current as { edges: Edge[] } | null)?.edges ?? [];
}

describe('strimziSource edges', () => {
  it.each([
    ['strimzi-kafka-node-pools', 'KafkaNodePool-brokers', 'Kafka-main'],
    ['strimzi-kafka-topics', 'KafkaTopic-orders', 'Kafka-main'],
    ['strimzi-kafka-users', 'KafkaUser-alice', 'Kafka-main'],
    ['strimzi-kafka-connectors', 'KafkaConnector-sink', 'KafkaConnect-main'],
    ['strimzi-kafka-rebalances', 'KafkaRebalance-rb', 'Kafka-main'],
  ])('%s links each resource to its owner on the same cluster', (id, child, owner) => {
    expect(edgesOf(id).map(edge => [edge.source, edge.target])).toEqual([
      [`${child}-east`, `${owner}-east`],
      [`${child}-west`, `${owner}-west`],
    ]);
  });
});
