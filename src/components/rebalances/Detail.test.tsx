import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../../testing/fakes';
import { KafkaRebalanceDetail } from './Detail';

const state = vi.hoisted(() => ({
  item: null as unknown,
  configMap: null as unknown,
  configMapError: null as unknown,
  useGet: vi.fn(),
}));

interface GridProps {
  extraInfo: (item: unknown) => Array<{ name: string; value: React.ReactNode; hide?: boolean }>;
  extraSections: (item: unknown) => Array<{ id: string; section: React.ReactNode }>;
}

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return {
    Link: fakes.FakeLink,
    SectionBox: fakes.FakeSectionBox,
    ConditionsSection: () => null,
    NameValueTable: ({ rows }: { rows: Array<{ name: string; value: React.ReactNode }> }) => (
      <dl>
        {rows.map(row => (
          <div key={row.name}>
            <dt>{row.name}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    ),
    DetailsGrid: ({ extraInfo, extraSections }: GridProps) => (
      <div>
        {extraInfo(state.item)
          .filter(row => !row.hide)
          .map(row => (
            <div key={row.name}>
              {row.name}: {row.value}
            </div>
          ))}
        {extraSections(state.item).map(section => (
          <div key={section.id}>{section.section}</div>
        ))}
      </div>
    ),
  };
});

vi.mock('../Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return { Authorized: fakes.AlwaysVisible };
});

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      ConfigMap: {
        useGet: (...args: unknown[]) => {
          state.useGet(...args);
          return [state.configMap, state.configMapError];
        },
      },
    },
  },
}));

vi.mock('../../resources/kafka', () => ({ Kafka: { detailsRoute: 'Kafka Cluster' } }));
vi.mock('../../resources/kafkaRebalance', () => ({ KafkaRebalance: {} }));
vi.mock('react-router-dom', () => ({ useParams: () => ({}) }));

function rebalance(stateName: string, status: Record<string, unknown> = {}) {
  const conditions = [{ type: stateName, status: 'True', message: 'Cruise Control is down' }];
  return new FakeResource(
    {
      kind: 'KafkaRebalance',
      metadata: { name: 'rb', namespace: 'prod' },
      spec: {},
      status: { conditions, ...status },
    },
    'west',
    {
      kafkaClusterName: 'main',
      mode: 'full',
      brokers: [],
      state: stateName,
      isTemplate: false,
      pendingAction: undefined,
      status: { conditions, ...status },
    }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.configMap = null;
  state.configMapError = null;
});

describe('KafkaRebalanceDetail', () => {
  it('shows why a rebalance failed', () => {
    state.item = rebalance('NotReady');
    render(<KafkaRebalanceDetail />);
    expect(screen.getByText(/Cruise Control is down\. Fix the cause/)).toBeTruthy();
  });

  it('shows the proposal', () => {
    state.item = rebalance('ProposalReady', { optimizationResult: { numReplicaMovements: 26 } });
    render(<KafkaRebalanceDetail />);
    expect(screen.getByText('Replica movements')).toBeTruthy();
    expect(screen.getByText('26')).toBeTruthy();
    expect(screen.queryByText(/Fix the cause/)).toBeNull();
  });

  it('says when there is no proposal yet', () => {
    state.item = rebalance('PendingProposal');
    render(<KafkaRebalanceDetail />);
    expect(screen.getByText('None yet')).toBeTruthy();
  });

  it('reads the progress of a running rebalance from its ConfigMap, on its cluster', () => {
    state.item = rebalance('Rebalancing', { progress: { rebalanceProgressConfigMap: 'rb' } });
    state.configMap = {
      jsonData: {
        data: { completedByteMovementPercentage: '40', estimatedTimeToCompletionInMinutes: '12' },
      },
    };
    render(<KafkaRebalanceDetail />);
    expect(state.useGet).toHaveBeenCalledWith('rb', 'prod', { cluster: 'west' });
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByText('About 12 minutes')).toBeTruthy();
  });

  it('explains when the progress cannot be read', () => {
    state.item = rebalance('Rebalancing', { progress: { rebalanceProgressConfigMap: 'rb' } });
    state.configMapError = { status: 403, message: 'configmaps "rb" is forbidden' };
    render(<KafkaRebalanceDetail />);
    expect(screen.getByText(/Progress is not available/)).toBeTruthy();
  });
});
