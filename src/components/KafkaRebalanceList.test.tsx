import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { createResource } from '../utils/strimziApi';
import { KafkaRebalanceList } from './KafkaRebalanceList';

const state = vi.hoisted(() => ({
  /** Kubernetes clusters where the user may not create. */
  denied: [] as string[],
  kafkasError: null as { status: number } | null,
  rebalances: [] as unknown[],
  kafkas: [] as unknown[],
  columns: [] as unknown[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Link: fakes.FakeLink,
    ResourceListView: (props: Parameters<ReturnType<typeof fakes.fakeListView>>[0]) => {
      state.columns = props.columns;
      return fakes.fakeListView(() => state.rebalances as FakeResource[])(props);
    },
  };
});

vi.mock('./Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Authorized: fakes.AlwaysVisible,
    useCreatableTargets: (resourceClass: unknown, clusters: Array<{ cluster?: string }> | null) =>
      fakes.creatableExcept(state.denied)(resourceClass, clusters),
  };
});

vi.mock('../resources', () => ({
  Kafka: { useList: () => ({ items: state.kafkas, error: state.kafkasError }) },
  KafkaRebalance: { apiName: 'kafkarebalances', apiVersion: ['kafka.strimzi.io/v1'] },
}));

vi.mock('../resources/kafka', () => ({ Kafka: { detailsRoute: 'Kafka Cluster' } }));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

vi.mock('../utils/strimziApi', () => ({ createResource: vi.fn().mockResolvedValue({}) }));

interface Options {
  state?: string;
  pendingAction?: string;
  isTemplate?: boolean;
}

function rebalance(name: string, cluster: string, options: Options = {}) {
  return new FakeResource(
    {
      kind: 'KafkaRebalance',
      metadata: { name, namespace: 'prod' },
      status: options.state
        ? { conditions: [{ type: options.state, status: 'True', lastTransitionTime: '' }] }
        : {},
    },
    cluster,
    {
      kafkaClusterName: 'main',
      mode: 'full',
      brokers: [],
      state: options.state,
      pendingAction: options.pendingAction,
      isTemplate: options.isTemplate ?? false,
    }
  );
}

const kafka = (name: string, cluster: string, cruiseControl: boolean) =>
  new FakeResource({ metadata: { name, namespace: 'prod' } }, cluster, {
    hasCruiseControl: cruiseControl,
  });

beforeEach(() => {
  state.denied = [];
  state.kafkasError = null;
  vi.clearAllMocks();
  state.rebalances = [];
  state.kafkas = [kafka('plain', 'east', false), kafka('main', 'west', true)];
});

const row = (name: string, cluster = 'west') =>
  screen.getByRole('row', { name: `${name} on ${cluster}` });
const dialog = (title: string) => screen.getByRole('dialog', { name: title });
const click = (scope: HTMLElement, name: string) =>
  fireEvent.click(within(scope).getByRole('button', { name }));

describe('KafkaRebalanceList actions', () => {
  it('approves a proposal on the cluster of the row, after a confirmation', async () => {
    const east = rebalance('rb', 'east', { state: 'ProposalReady' });
    const west = rebalance('rb', 'west', { state: 'ProposalReady' });
    state.rebalances = [east, west];
    render(<KafkaRebalanceList />);

    click(row('rb'), 'Approve');
    expect(west.patch).not.toHaveBeenCalled();
    click(dialog('Approve rebalance'), 'Approve');

    await waitFor(() =>
      expect(west.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/rebalance': 'approve' } },
      })
    );
    expect(east.patch).not.toHaveBeenCalled();
    expect(await screen.findByText('Rebalance "rb" approved')).toBeTruthy();
  });

  it('refreshes a proposal at once', async () => {
    const rb = rebalance('rb', 'west', { state: 'Ready' });
    state.rebalances = [rb];
    render(<KafkaRebalanceList />);

    click(row('rb'), 'Refresh');

    await waitFor(() =>
      expect(rb.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/rebalance': 'refresh' } },
      })
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('stops a running rebalance, after a warning', async () => {
    const rb = rebalance('rb', 'west', { state: 'Rebalancing' });
    state.rebalances = [rb];
    render(<KafkaRebalanceList />);

    click(row('rb'), 'Stop');
    expect(within(dialog('Stop rebalance')).getByText(/moves already done stay/)).toBeTruthy();
    click(dialog('Stop rebalance'), 'Stop');

    await waitFor(() =>
      expect(rb.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/rebalance': 'stop' } },
      })
    );
  });

  it('waits while the operator has not acted on a request', () => {
    state.rebalances = [
      rebalance('rb', 'west', { state: 'ProposalReady', pendingAction: 'approve' }),
    ];
    render(<KafkaRebalanceList />);

    const approve = within(row('rb')).getByRole('button', { name: 'Approve requested' });
    const refresh = within(row('rb')).getByRole('button', { name: 'Refresh' });
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    expect((refresh as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers nothing while a proposal is pending, nor on a template', () => {
    state.rebalances = [
      rebalance('pending', 'west', { state: 'PendingProposal' }),
      rebalance('template', 'west', { state: 'ProposalReady', isTemplate: true }),
    ];
    render(<KafkaRebalanceList />);

    for (const name of ['pending', 'template']) {
      expect(
        within(row(name))
          .getAllByRole('button')
          .map(b => b.textContent)
      ).toEqual(['Delete']);
    }
    expect(within(row('template')).getByText('Template')).toBeTruthy();
  });

  it('deletes the rebalance of the row, after a confirmation', async () => {
    const rb = rebalance('rb', 'west', { state: 'Ready' });
    state.rebalances = [rb];
    render(<KafkaRebalanceList />);

    click(row('rb'), 'Delete');
    click(dialog('Delete rebalance'), 'Delete');

    await waitFor(() => expect(rb.delete).toHaveBeenCalledTimes(1));
  });
});

describe('KafkaRebalanceList create', () => {
  const field = (label: RegExp) => within(dialog('Create rebalance')).getByLabelText(label);

  it('creates a rebalance on a Kafka cluster that runs Cruise Control', async () => {
    render(<KafkaRebalanceList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Rebalance' }));
    fireEvent.change(field(/^Name\W*$/), { target: { value: 'grow' } });
    fireEvent.change(field(/^Mode/), { target: { value: 'add-brokers' } });
    fireEvent.change(field(/^Broker IDs/), { target: { value: '13, 14' } });
    fireEvent.click(field(/Approve automatically/));
    click(dialog('Create rebalance'), 'Create');

    await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1));
    const [resourceClass, resource, cluster] = vi.mocked(createResource).mock.calls[0];
    expect(resourceClass.apiName).toBe('kafkarebalances');
    expect(cluster).toBe('west');
    expect(resource).toEqual({
      kind: 'KafkaRebalance',
      metadata: {
        name: 'grow',
        namespace: 'prod',
        labels: { 'strimzi.io/cluster': 'main' },
        annotations: { 'strimzi.io/rebalance-auto-approval': 'true' },
      },
      spec: { mode: 'add-brokers', brokers: [13, 14] },
    });
  });

  it('does not create an add-brokers rebalance without brokers', () => {
    render(<KafkaRebalanceList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Rebalance' }));
    fireEvent.change(field(/^Name\W*$/), { target: { value: 'grow' } });
    fireEvent.change(field(/^Mode/), { target: { value: 'add-brokers' } });
    click(dialog('Create rebalance'), 'Create');

    expect(createResource).not.toHaveBeenCalled();
    expect(within(dialog('Create rebalance')).getByText('Required for this mode')).toBeTruthy();
  });

  it('offers no Create when the user may not create rebalances next to Cruise Control', () => {
    state.denied = ['west'];
    render(<KafkaRebalanceList />);

    expect(screen.queryByRole('button', { name: '+ Create Rebalance' })).toBeNull();
  });

  it('offers no Create when the Kafka clusters could not be read', () => {
    state.kafkas = [];
    state.kafkasError = { status: 403 };
    render(<KafkaRebalanceList />);

    expect(screen.queryByRole('button', { name: '+ Create Rebalance' })).toBeNull();
  });

  it('explains what to do when no cluster runs Cruise Control', () => {
    state.kafkas = [kafka('plain', 'east', false)];
    render(<KafkaRebalanceList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Rebalance' }));

    expect(within(dialog('Create rebalance')).getByText(/runs Cruise Control/)).toBeTruthy();
    const create = within(dialog('Create rebalance')).getByRole('button', { name: 'Create' });
    expect((create as HTMLButtonElement).disabled).toBe(true);
  });

  it('gives the actions cell a value that changes with the rebalance, so its buttons are redrawn', () => {
    render(<KafkaRebalanceList />);
    const actions = state.columns.find(
      column => typeof column !== 'string' && (column as { id: string }).id === 'actions'
    ) as { getValue: (item: unknown) => string };
    const version = (resourceVersion: string) =>
      new FakeResource(
        { kind: 'KafkaRebalance', metadata: { name: 'r', namespace: 'prod', resourceVersion } },
        'east'
      );

    expect(actions.getValue(version('41'))).not.toBe(actions.getValue(version('42')));
  });
});
