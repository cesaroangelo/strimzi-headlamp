import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { KafkaConnectorList } from './KafkaConnectorList';

const state = vi.hoisted(() => ({ connectors: [] as unknown[] }));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Link: fakes.FakeLink,
    ResourceListView: fakes.fakeListView(() => state.connectors as FakeResource[]),
    SectionBox: fakes.FakeSectionBox,
    SimpleTable: fakes.FakeSimpleTable,
  };
});

vi.mock('./Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return { Authorized: fakes.AlwaysVisible };
});

vi.mock('../resources/kafka', () => ({ Kafka: {} }));
vi.mock('../resources/kafkaConnect', () => ({
  KafkaConnect: { detailsRoute: 'Kafka Connect Cluster' },
}));
vi.mock('../resources/kafkaConnector', () => ({ KafkaConnector: {} }));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

function connector(name: string, cluster: string, desiredState: string) {
  return new FakeResource(
    { kind: 'KafkaConnector', metadata: { name, namespace: 'prod' } },
    cluster,
    {
      desiredState,
      connectClusterName: 'connect',
      connectorClass: 'org.example.FileSink',
      failedTaskCount: 0,
      restartRequested: false,
      tasks: [],
    }
  );
}

let east: FakeResource;
let west: FakeResource;

beforeEach(() => {
  east = connector('sink', 'east', 'running');
  west = connector('sink', 'west', 'running');
  state.connectors = [east, west];
});

const row = (name: string, cluster: string) =>
  screen.getByRole('row', { name: `${name} on ${cluster}` });

const confirm = (action: string) =>
  fireEvent.click(
    within(screen.getByRole('dialog', { name: `${action} connector` })).getByRole('button', {
      name: action,
    })
  );

describe('KafkaConnectorList', () => {
  it('pauses the connector on the cluster of the row, with a one-field patch', async () => {
    render(<KafkaConnectorList />);

    fireEvent.click(within(row('sink', 'west')).getByRole('button', { name: 'Pause' }));
    confirm('Pause');

    await waitFor(() => expect(west.patch).toHaveBeenCalledWith({ spec: { state: 'paused' } }));
    expect(east.patch).not.toHaveBeenCalled();
    expect(await screen.findByText('Connector "sink" paused')).toBeTruthy();
  });

  it('offers Resume for a paused connector and Start for a stopped one', async () => {
    const paused = connector('paused-one', 'east', 'paused');
    const stopped = connector('stopped-one', 'east', 'stopped');
    state.connectors = [paused, stopped];
    render(<KafkaConnectorList />);

    fireEvent.click(within(row('paused-one', 'east')).getByRole('button', { name: 'Resume' }));
    confirm('Resume');
    await waitFor(() => expect(paused.patch).toHaveBeenCalledWith({ spec: { state: 'running' } }));
    // The dialog fades out; until it is gone the page behind it is hidden.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(row('stopped-one', 'east')).getByRole('button', { name: 'Start' }));
    confirm('Start');
    await waitFor(() => expect(stopped.patch).toHaveBeenCalledWith({ spec: { state: 'running' } }));
  });

  it('restarts the connector on the cluster of the row', async () => {
    render(<KafkaConnectorList />);

    fireEvent.click(within(row('sink', 'west')).getByRole('button', { name: 'Restart' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Restart connector' })).getByRole('button', {
        name: 'Restart',
      })
    );

    await waitFor(() =>
      expect(west.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/restart': 'true' } },
      })
    );
    expect(east.patch).not.toHaveBeenCalled();
  });

  it('offers no restart for a connector that is not meant to run', () => {
    state.connectors = [connector('paused-one', 'east', 'paused')];
    render(<KafkaConnectorList />);

    expect(screen.queryByRole('button', { name: 'Restart' })).toBeNull();
  });

  it('changes nothing when the user cancels', () => {
    render(<KafkaConnectorList />);

    fireEvent.click(within(row('sink', 'west')).getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(west.patch).not.toHaveBeenCalled();
  });

  it('shows the API error when the patch fails', async () => {
    west.patch.mockRejectedValue(new Error('forbidden'));
    render(<KafkaConnectorList />);

    fireEvent.click(within(row('sink', 'west')).getByRole('button', { name: 'Pause' }));
    confirm('Pause');

    expect(await screen.findByText('forbidden')).toBeTruthy();
  });

  it('links to the Connect cluster and shows the class without its package', () => {
    render(<KafkaConnectorList />);

    const link = within(row('sink', 'west')).getByRole('link', { name: 'connect' });
    expect(link.getAttribute('href')).toBe('west/Kafka Connect Cluster/prod/connect');
    expect(within(row('sink', 'west')).getByText('FileSink')).toBeTruthy();
  });
});
