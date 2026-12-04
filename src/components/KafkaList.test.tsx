import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KafkaList } from './KafkaList';

interface Column {
  id?: string;
  getValue?: (item: unknown) => unknown;
  render?: (item: unknown) => React.ReactNode;
}

const state = vi.hoisted(() => ({
  pools: null as unknown[] | null,
  listeners: new Set<() => void>(),
  /** The query of each node pool list. */
  queries: [] as unknown[],
}));

function setPools(pools: unknown[]) {
  state.pools = pools;
  state.listeners.forEach(listener => listener());
}

const kafka = {
  cluster: 'east',
  metadata: { name: 'main', namespace: 'prod' },
  replicasDisplay: (pools: Array<{ spec: { replicas: number } }> = []) =>
    pools.length ? String(pools.reduce((sum, pool) => sum + pool.spec.replicas, 0)) : '-',
};

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  // Like Headlamp's table, this one keeps the columns of its first render.
  ResourceListView: function StaleListView({ columns }: { columns: (string | Column)[] }) {
    const [kept] = React.useState(columns);
    const replicas = kept.find(c => typeof c !== 'string' && c.id === 'replicas') as Column;
    return (
      <div role="cell" aria-label="replicas">
        {replicas.render ? replicas.render(kafka) : String(replicas.getValue?.(kafka))}
      </div>
    );
  },
}));

vi.mock('../resources', () => ({
  KafkaNodePool: {
    useList: (query: unknown) => {
      state.queries.push(query);
      const pools = React.useSyncExternalStore(
        listener => {
          state.listeners.add(listener);
          return () => state.listeners.delete(listener);
        },
        () => state.pools
      );
      return { items: pools };
    },
  },
}));

vi.mock('../resources/kafka', () => ({ Kafka: {} }));
vi.mock('./KafkaTopologyModal', () => ({ KafkaTopologyModal: () => null }));
vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

function pool(name: string, replicas: number) {
  return {
    cluster: 'east',
    jsonData: {
      metadata: { name, namespace: 'prod', labels: { 'strimzi.io/cluster': 'main' } },
      spec: { replicas },
    },
  };
}

beforeEach(() => {
  state.pools = null;
  state.listeners.clear();
  state.queries = [];
});

describe('KafkaList', () => {
  it('shows the replicas of node pools that load after the first render', () => {
    render(<KafkaList />);
    expect(screen.getByRole('cell', { name: 'replicas' }).textContent).toBe('-');

    act(() => setPools([pool('brokers', 3), pool('controllers', 1)]));

    expect(screen.getByRole('cell', { name: 'replicas' }).textContent).toBe('4');
  });

  it('reads the node pools of a row in the namespace of its Kafka cluster', () => {
    render(<KafkaList />);

    // A user who may read only some namespaces cannot list them everywhere.
    expect(state.queries).toContainEqual({ cluster: 'east', namespace: 'prod' });
  });
});
