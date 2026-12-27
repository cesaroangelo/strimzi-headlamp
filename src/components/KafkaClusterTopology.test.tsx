import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kafka } from '../resources';
import { KafkaClusterTopology } from './KafkaClusterTopology';

interface FakeNode {
  id: string;
  data: { label?: React.ReactNode };
}

interface FlowProps {
  nodes: FakeNode[];
  onNodeClick?: (event: React.MouseEvent, node: FakeNode) => void;
}

const state = vi.hoisted(() => ({
  live: null as unknown,
  pools: [] as unknown[] | null,
  podSets: [] as unknown[] | null,
  pods: [] as unknown[] | null,
  errors: { pools: null, podSets: null, pods: null } as Record<string, unknown>,
  readOnly: [] as unknown[],
  useGet: vi.fn(),
  useList: vi.fn(),
}));

// React Flow needs a real browser. This stand-in renders each label node as
// a clickable block, which is all the container decides.
vi.mock('@xyflow/react', () => ({
  ReactFlow: ({ nodes, onNodeClick }: FlowProps) => (
    <div>
      {nodes
        .filter(node => node.data.label)
        .map(node => (
          <div key={node.id} data-testid={node.id} onClick={e => onNodeClick?.(e, node)}>
            {node.data.label}
          </div>
        ))}
    </div>
  ),
  ReactFlowProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  Background: () => null,
  Controls: () => null,
  useReactFlow: () => ({}),
  useStore: () => false,
}));

vi.mock('@xyflow/react/dist/style.css', () => ({}));

function list(kind: 'pools' | 'podSets' | 'pods') {
  return (query: unknown) => {
    state.useList(kind, query);
    return [state[kind], state.errors[kind]];
  };
}

vi.mock('../resources', () => ({
  CLUSTER_LABEL: 'strimzi.io/cluster',
  Kafka: {
    useGet: (...args: unknown[]) => {
      state.useGet(...args);
      return [state.live, null];
    },
  },
  KafkaNodePool: { useList: list('pools') },
  StrimziPodSet: { useList: list('podSets') },
}));

vi.mock('./Authorized', () => ({
  useAuthorizations: (items: unknown[], verb: string) =>
    items.map(item => verb === 'update' && !state.readOnly.includes(item)),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { ResourceClasses: { Pod: { useList: list('pods') } } },
}));

const resource = (jsonData: Record<string, unknown>) => ({
  jsonData,
  metadata: jsonData.metadata as { name: string; namespace: string },
  cluster: 'west',
});

function kafkaResource(replicas: number) {
  return resource({
    kind: 'Kafka',
    metadata: { name: 'main', namespace: 'prod' },
    spec: { kafka: { replicas, listeners: [] } },
    status: { conditions: [{ type: 'Ready', status: 'True' }] },
  });
}

const brokers = resource({
  kind: 'KafkaNodePool',
  metadata: { name: 'brokers', namespace: 'prod' },
  spec: { roles: ['broker'], replicas: 1 },
  status: { nodeIds: [0] },
});
const podSet = resource({ metadata: { name: 'main-brokers', namespace: 'prod' } });
const pod = resource({
  metadata: { name: 'main-brokers-0', namespace: 'prod' },
  status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }] },
});

const opened = kafkaResource(1);
const onEditResource = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  state.live = opened;
  state.pools = [brokers];
  state.podSets = [podSet];
  state.pods = [pod];
  state.errors = { pools: null, podSets: null, pods: null };
  state.readOnly = [];
});

const show = (editable = true) =>
  render(
    <KafkaClusterTopology
      kafka={opened as unknown as Kafka}
      onEditResource={editable ? onEditResource : undefined}
    />
  );

describe('KafkaClusterTopology', () => {
  it('waits until every list has answered', () => {
    state.pods = null;
    show();
    expect(screen.getByText('Loading topology...')).toBeTruthy();
    expect(screen.queryByTestId('cluster-label')).toBeNull();
  });

  it('reads everything from the Kafka cluster’s own cluster and namespace', () => {
    show();
    expect(state.useGet).toHaveBeenCalledWith('main', 'prod', { cluster: 'west' });
    const query = { cluster: 'west', namespace: 'prod', labelSelector: 'strimzi.io/cluster=main' };
    for (const kind of ['pools', 'podSets', 'pods']) {
      expect(state.useList).toHaveBeenCalledWith(kind, query);
    }
  });

  it('draws the node pools, pod sets and pods', () => {
    show();
    expect(screen.getByTestId('pool-brokers-label').textContent).toContain('brokers');
    expect(screen.getByTestId('podset-main-brokers-label').textContent).toContain(
      'Ready Pods: 1/1'
    );
    expect(screen.getByTestId('pod-main-brokers-0').textContent).toContain('Phase: Running');
  });

  it('opens the node pool in the editor', () => {
    show();
    fireEvent.click(screen.getByTestId('pool-brokers-label'));
    expect(onEditResource).toHaveBeenCalledWith(brokers);
  });

  it('opens the live Kafka cluster, not the copy the dialog was opened with', () => {
    const live = kafkaResource(1);
    state.live = live;
    show();
    fireEvent.click(screen.getByTestId('cluster-label'));
    expect(onEditResource).toHaveBeenCalledWith(live);
  });

  it('opens nothing from a pod set or a pod', () => {
    show();
    fireEvent.click(screen.getByTestId('podset-main-brokers-label'));
    fireEvent.click(screen.getByTestId('pod-main-brokers-0'));
    expect(onEditResource).not.toHaveBeenCalled();
  });

  it('offers no edit of what the user may not update', () => {
    state.readOnly = [opened];
    show();
    expect(screen.queryByRole('button', { name: 'Edit Kafka main' })).toBeNull();
    fireEvent.click(screen.getByTestId('cluster-label'));
    expect(onEditResource).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Edit KafkaNodePool brokers' }));
    expect(onEditResource).toHaveBeenCalledWith(brokers);
  });

  it('opens nothing without an editor', () => {
    show(false);
    fireEvent.click(screen.getByTestId('pool-brokers-label'));
    fireEvent.click(screen.getByTestId('cluster-label'));
    expect(onEditResource).not.toHaveBeenCalled();
  });

  it('warns about a list that failed, and not about a resource type that is missing', () => {
    state.podSets = null;
    state.errors.podSets = { status: 429, message: 'storage is initializing' };
    state.pods = null;
    state.errors.pods = { status: 404 };
    show();
    expect(
      screen.getByText(
        'Could not load pod sets: storage is initializing. The topology may be incomplete.'
      )
    ).toBeTruthy();
    expect(screen.queryByText(/pods/)).toBeNull();
    expect(screen.getByTestId('pool-brokers-label')).toBeTruthy();
  });
});
