import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { createResource } from '../utils/strimziApi';
import { KafkaTopicList } from './KafkaTopicList';

// Two Kubernetes clusters, each with a topic of the same name: the case in
// which an action sent to "the current cluster" hits the wrong topic.
const state = vi.hoisted(() => ({
  /** Kubernetes clusters where the user may not create. */
  denied: [] as string[],
  kafkasError: null as { status: number } | null,
  topics: [] as unknown[],
  kafkas: [] as unknown[],
  installed: true,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    ResourceListView: fakes.fakeListView(() => state.topics as FakeResource[]),
    SectionBox: ({ title }: { title: string }) => <div>{title}</div>,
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
  KafkaTopic: { apiName: 'kafkatopics', apiVersion: ['kafka.strimzi.io/v1'] },
}));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: state.installed }),
}));

vi.mock('../utils/strimziApi', () => ({ createResource: vi.fn().mockResolvedValue({}) }));

function topic(cluster: string) {
  return new FakeResource(
    {
      kind: 'KafkaTopic',
      metadata: { name: 'orders', namespace: 'prod', labels: { 'strimzi.io/cluster': 'main' } },
      spec: { partitions: 6, replicas: 3 },
    },
    cluster,
    { kafkaClusterName: 'main', partitions: 6, replicas: 3, readyStatus: 'True' }
  );
}

let east: FakeResource;
let west: FakeResource;

beforeEach(() => {
  state.denied = [];
  state.kafkasError = null;
  vi.clearAllMocks();
  east = topic('east');
  west = topic('west');
  state.topics = [east, west];
  state.kafkas = [
    new FakeResource({ metadata: { name: 'main', namespace: 'prod' } }, 'east'),
    new FakeResource({ metadata: { name: 'main', namespace: 'prod' } }, 'west'),
  ];
  state.installed = true;
});

const row = (cluster: string) => screen.getByRole('row', { name: `orders on ${cluster}` });

describe('KafkaTopicList', () => {
  it('deletes the topic on the cluster of the row, not on the first cluster', async () => {
    render(<KafkaTopicList />);

    fireEvent.click(within(row('west')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete topic' })).getByRole('button', {
        name: 'Delete',
      })
    );

    await waitFor(() => expect(west.delete).toHaveBeenCalledTimes(1));
    expect(east.delete).not.toHaveBeenCalled();
    expect(await screen.findByText('Topic "orders" deleted')).toBeTruthy();
  });

  it('says what deleting does to the topic in Kafka', async () => {
    state.topics = [
      topic('east'),
      new FakeResource(
        { kind: 'KafkaTopic', metadata: { name: 'orders', namespace: 'prod' } },
        'west',
        { managed: false }
      ),
    ];
    render(<KafkaTopicList />);
    const dialog = () => screen.getByRole('dialog', { name: 'Delete topic' });

    fireEvent.click(within(row('east')).getByRole('button', { name: 'Delete' }));
    expect(dialog().textContent).toMatch(/also deletes the topic and its messages in Kafka/);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(row('west')).getByRole('button', { name: 'Delete' }));
    expect(dialog().textContent).toMatch(/does not manage it, so the topic stays in Kafka/);
  });

  it('does not delete when the user cancels', () => {
    render(<KafkaTopicList />);

    fireEvent.click(within(row('west')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(west.delete).not.toHaveBeenCalled();
    expect(east.delete).not.toHaveBeenCalled();
  });

  it('patches only what changed, on the cluster of the row', async () => {
    render(<KafkaTopicList />);

    fireEvent.click(within(row('west')).getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Partitions'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(west.patch).toHaveBeenCalledWith({ spec: { partitions: 12 } }));
    expect(east.patch).not.toHaveBeenCalled();
  });

  it('sends nothing when the edit form is saved unchanged', async () => {
    render(<KafkaTopicList />);

    fireEvent.click(within(row('east')).getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByText('Topic "orders" has no changes')).toBeTruthy();
    expect(east.patch).not.toHaveBeenCalled();
  });

  it('shows the API error and keeps the form open when the save fails', async () => {
    west.patch.mockRejectedValue(new Error('admission webhook denied the request'));
    render(<KafkaTopicList />);

    fireEvent.click(within(row('west')).getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Partitions'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByText('admission webhook denied the request')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Edit topic' })).toBeTruthy();
  });

  it('creates the topic on the Kubernetes cluster picked in the form', async () => {
    render(<KafkaTopicList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Topic' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'payments' },
    });
    fireEvent.change(screen.getByLabelText('Kubernetes cluster'), { target: { value: 'west' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1));
    const [resourceClass, resource, cluster] = vi.mocked(createResource).mock.calls[0];
    expect(resourceClass.apiName).toBe('kafkatopics');
    expect(resource.metadata).toEqual({
      name: 'payments',
      namespace: 'prod',
      labels: { 'strimzi.io/cluster': 'main' },
    });
    expect(cluster).toBe('west');
  });

  it('offers only the Kafka clusters where the user may create topics', async () => {
    state.denied = ['east'];
    render(<KafkaTopicList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Topic' }));
    expect(screen.queryByLabelText('Kubernetes cluster')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'payments' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createResource).mock.calls[0][2]).toBe('west');
  });

  it('offers no Create when the user may create topics next to no Kafka cluster', () => {
    state.denied = ['east', 'west'];
    render(<KafkaTopicList />);

    expect(screen.getByText('Kafka Topics')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Create Topic' })).toBeNull();
  });

  it('offers no Create when the Kafka clusters could not be read', () => {
    state.kafkas = [];
    state.kafkasError = { status: 403 };
    render(<KafkaTopicList />);

    expect(screen.queryByRole('button', { name: '+ Create Topic' })).toBeNull();
  });

  it('keeps Edit on a topic where the user may not create', () => {
    state.denied = ['east', 'west'];
    render(<KafkaTopicList />);

    fireEvent.click(within(row('east')).getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('dialog', { name: 'Edit topic' })).toBeTruthy();
  });

  it('shows a topic whose reconciliation is paused as Paused, not Unknown', () => {
    state.topics = [
      new FakeResource(
        { kind: 'KafkaTopic', metadata: { name: 'orders', namespace: 'prod' } },
        'east',
        { readyStatus: undefined, reconciliationPaused: true }
      ),
    ];
    render(<KafkaTopicList />);

    expect(within(row('east')).getByText('Paused')).toBeTruthy();
  });

  it('says so when Strimzi is not installed', () => {
    state.installed = false;
    render(<KafkaTopicList />);

    expect(screen.getByText('Strimzi not detected')).toBeTruthy();
    expect(screen.queryByText('Kafka Topics')).toBeNull();
  });
});
