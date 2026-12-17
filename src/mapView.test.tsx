import React from 'react';
import { render, renderHook, screen } from '@testing-library/react';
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
    // Clients of Kafka name it only by its bootstrap Service.
    KafkaConnect: both('KafkaConnect', 'main').map(c => ({
      ...c,
      bootstrapServers: 'main-kafka-bootstrap:9092',
    })),
    KafkaBridge: both('KafkaBridge', 'http').map(b => ({
      ...b,
      bootstrapServers: 'main-kafka-bootstrap.prod.svc:9092',
    })),
    // The target is in view; the source is outside Kubernetes, so it has no node.
    KafkaMirrorMaker2: both('KafkaMirrorMaker2', 'mm2').map(m => ({
      ...m,
      target: { alias: 'main', bootstrapServers: 'main-kafka-bootstrap:9092' },
      mirrors: [{ source: { alias: 'ext', bootstrapServers: 'kafka.example.com:9092' } }],
    })),
    KafkaConnector: both('KafkaConnector', 'sink', owned),
    KafkaRebalance: both('KafkaRebalance', 'rb', owned),
    detailError: '',
    /** Error of a list, by kind. */
    errors: {} as Record<string, unknown>,
  };
});

vi.mock('./resources/kafka', () => ({
  Kafka: { useList: () => [state.Kafka, state.errors.Kafka ?? null] },
}));
vi.mock('./resources/kafkaNodePool', () => ({
  KafkaNodePool: { useList: () => [state.KafkaNodePool, state.errors.KafkaNodePool ?? null] },
}));
vi.mock('./resources/kafkaTopic', () => ({
  KafkaTopic: { useList: () => [state.KafkaTopic, state.errors.KafkaTopic ?? null] },
}));
vi.mock('./resources/kafkaUser', () => ({
  KafkaUser: { useList: () => [state.KafkaUser, state.errors.KafkaUser ?? null] },
}));
vi.mock('./resources/kafkaConnect', () => ({
  KafkaConnect: { useList: () => [state.KafkaConnect, state.errors.KafkaConnect ?? null] },
}));
vi.mock('./resources/kafkaConnector', () => ({
  KafkaConnector: { useList: () => [state.KafkaConnector, state.errors.KafkaConnector ?? null] },
}));

vi.mock('./resources/kafkaMirrorMaker2', () => ({
  KafkaMirrorMaker2: {
    useList: () => [state.KafkaMirrorMaker2, state.errors.KafkaMirrorMaker2 ?? null],
  },
}));
vi.mock('./resources/kafkaBridge', () => ({
  KafkaBridge: { useList: () => [state.KafkaBridge, state.errors.KafkaBridge ?? null] },
}));

vi.mock('./resources/kafkaRebalance', () => ({
  KafkaRebalance: { useList: () => [state.KafkaRebalance, state.errors.KafkaRebalance ?? null] },
}));

vi.mock('./components/rebalances/Detail', () => ({ KafkaRebalanceDetail: () => null }));
vi.mock('./components/kafkas/Detail', () => ({ KafkaDetail: () => null }));
vi.mock('./components/nodepools/Detail', () => ({ KafkaNodePoolDetail: () => null }));
vi.mock('./components/topics/Detail', () => ({
  KafkaTopicDetail: () => {
    if (state.detailError) throw new Error(state.detailError);
    return null;
  },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));
vi.mock('./components/users/Detail', () => ({ KafkaUserDetail: () => null }));
vi.mock('./components/connects/Detail', () => ({ KafkaConnectDetail: () => null }));
vi.mock('./components/connectors/Detail', () => ({ KafkaConnectorDetail: () => null }));
vi.mock('./components/mirrormaker2s/Detail', () => ({ KafkaMirrorMaker2Detail: () => null }));
vi.mock('./components/bridges/Detail', () => ({ KafkaBridgeDetail: () => null }));

interface Edge {
  source: string;
  target: string;
}

function sourceData(id: string): unknown {
  const source = strimziSource.sources.find(s => s.id === id);
  if (!source) throw new Error(`no map source ${id}`);
  return renderHook(() => source.useData()).result.current;
}

function edgesOf(id: string): Edge[] {
  return (sourceData(id) as { edges: Edge[] } | null)?.edges ?? [];
}

describe('strimziSource while a list loads or fails', () => {
  it('waits for a list that loads, and shows nothing for one that fails', () => {
    const topics = state.KafkaTopic;
    try {
      (state as { KafkaTopic: unknown }).KafkaTopic = null;
      expect(sourceData('strimzi-kafka-topics')).toBeNull();

      // A user who may not list topics: the map must not wait for them.
      state.errors.KafkaTopic = { status: 403 };
      expect(sourceData('strimzi-kafka-topics')).toEqual({ nodes: [], edges: [] });
    } finally {
      state.KafkaTopic = topics;
      delete state.errors.KafkaTopic;
    }
  });
});

describe('strimziSource edges', () => {
  it.each([
    ['strimzi-kafka-node-pools', 'KafkaNodePool-brokers', 'Kafka-main'],
    ['strimzi-kafka-topics', 'KafkaTopic-orders', 'Kafka-main'],
    ['strimzi-kafka-users', 'KafkaUser-alice', 'Kafka-main'],
    ['strimzi-kafka-connectors', 'KafkaConnector-sink', 'KafkaConnect-main'],
    ['strimzi-kafka-rebalances', 'KafkaRebalance-rb', 'Kafka-main'],
    ['strimzi-kafka-connects', 'KafkaConnect-main', 'Kafka-main'],
    ['strimzi-kafka-bridges', 'KafkaBridge-http', 'Kafka-main'],
    ['strimzi-kafka-mirrormaker2s', 'KafkaMirrorMaker2-mm2', 'Kafka-main'],
  ])('%s links each resource to its owner on the same cluster', (id, child, owner) => {
    expect(edgesOf(id).map(edge => [edge.source, edge.target])).toEqual([
      [`${child}-east`, `${owner}-east`],
      [`${child}-west`, `${owner}-west`],
    ]);
  });
});

type Details = React.ComponentType<{ node: unknown }>;

function topicNodes() {
  const source = strimziSource.sources.find(s => s.id === 'strimzi-kafka-topics');
  if (!source) throw new Error('no topic source');
  return renderHook(() => source.useData() as { nodes: Array<{ detailsComponent: Details }> });
}

describe('strimziSource details panel', () => {
  it('keeps its component when the data changes, so an open dialog in it stays open', () => {
    const { result, rerender } = topicNodes();
    const before = result.current.nodes[0].detailsComponent;

    // A watch update: a new list with the same topics.
    state.KafkaTopic = [...state.KafkaTopic];
    rerender();

    expect(result.current.nodes[0].detailsComponent).toBe(before);
  });

  it('shows an error of the detail page in the panel, not in the whole map', () => {
    const Details = topicNodes().result.current.nodes[0].detailsComponent;
    state.detailError = 'boom';
    // React reports the error it caught; keep the test output clean.
    const silence = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', silence);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      render(<Details node={{ kubeObject: { jsonData: state.KafkaTopic[0], cluster: 'east' } }} />);
      expect(screen.getByRole('region', { name: 'Strimzi plugin error' }).textContent).toContain(
        'boom'
      );
    } finally {
      state.detailError = '';
      window.removeEventListener('error', silence);
      vi.mocked(console.error).mockRestore();
    }
  });
});
