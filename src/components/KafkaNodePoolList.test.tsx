import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { KafkaNodePoolList } from './KafkaNodePoolList';

const state = vi.hoisted(() => ({ pools: [] as unknown[], kafkaPaused: false }));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Link: fakes.FakeLink,
    ResourceListView: fakes.fakeListView(() => state.pools as FakeResource[]),
    SectionBox: fakes.FakeSectionBox,
  };
});

vi.mock('./Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return { Authorized: fakes.AlwaysVisible };
});

vi.mock('../resources/kafkaNodePool', () => ({ KafkaNodePool: {} }));

vi.mock('../resources/kafka', () => ({
  Kafka: {
    detailsRoute: 'Kafka Cluster',
    useGet: () => [{ reconciliationPaused: state.kafkaPaused }, null],
  },
}));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

function pool(cluster: string, replicas = 3) {
  return new FakeResource(
    { kind: 'KafkaNodePool', metadata: { name: 'brokers', namespace: 'prod' } },
    cluster,
    {
      kafkaClusterName: 'main',
      roles: ['broker'],
      replicas,
      storageDisplay: 'persistent-claim 100Gi',
      nodeIds: [0, 1, 2],
    }
  );
}

let east: FakeResource;
let west: FakeResource;

beforeEach(() => {
  east = pool('east');
  west = pool('west');
  state.pools = [east, west];
  state.kafkaPaused = false;
});

const openScale = (cluster: string) =>
  fireEvent.click(
    within(screen.getByRole('row', { name: `brokers on ${cluster}` })).getByRole('button', {
      name: 'Scale',
    })
  );

const replicasField = () => screen.getByLabelText('Replicas') as HTMLInputElement;
const scaleButton = () =>
  within(screen.getByRole('dialog')).getByRole('button', { name: 'Scale' }) as HTMLButtonElement;

describe('KafkaNodePoolList', () => {
  it('scales the pool on the cluster of the row, changing only the replicas', async () => {
    render(<KafkaNodePoolList />);

    openScale('west');
    expect(replicasField().value).toBe('3');
    fireEvent.change(replicasField(), { target: { value: '5' } });
    fireEvent.click(scaleButton());

    await waitFor(() => expect(west.patch).toHaveBeenCalledWith({ spec: { replicas: 5 } }));
    expect(east.patch).not.toHaveBeenCalled();
    expect(await screen.findByText('Node pool "brokers" scaled to 5')).toBeTruthy();
  });

  it('does not send a scale that changes nothing', () => {
    render(<KafkaNodePoolList />);

    openScale('west');

    expect(scaleButton().disabled).toBe(true);
  });

  it.each(['', '-1', '2.5', 'many'])('refuses "%s" as a number of replicas', value => {
    render(<KafkaNodePoolList />);

    openScale('west');
    fireEvent.change(replicasField(), { target: { value } });

    expect(scaleButton().disabled).toBe(true);
    expect(west.patch).not.toHaveBeenCalled();
  });

  it('warns before scaling down', () => {
    render(<KafkaNodePoolList />);

    openScale('west');
    expect(screen.queryByText(/Scaling down removes/)).toBeNull();
    fireEvent.change(replicasField(), { target: { value: '2' } });

    expect(screen.getByText(/Scaling down removes/)).toBeTruthy();
  });

  it.each([
    [false, 0],
    [true, 1],
  ])('with reconciliation paused: %s, shows %i warning that the scale waits', (paused, count) => {
    state.kafkaPaused = paused;
    render(<KafkaNodePoolList />);
    openScale('west');
    expect(screen.queryAllByText(/is paused/)).toHaveLength(count);
  });

  it('keeps the dialog open and shows the reason when the operator refuses', async () => {
    west.patch.mockRejectedValue(new Error('admission webhook denied the request'));
    render(<KafkaNodePoolList />);

    openScale('west');
    fireEvent.change(replicasField(), { target: { value: '5' } });
    fireEvent.click(scaleButton());

    expect(await screen.findByText('admission webhook denied the request')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Scale node pool brokers' })).toBeTruthy();
  });
});
