import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../../testing/fakes';
import type { KafkaNodePool } from '../../resources/kafkaNodePool';
import { RestartPodButton, RestartPoolButton, type Pod } from './RestartPods';

const state = vi.hoisted(() => ({
  kafka: null as unknown,
  useGet: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return { AuthVisible: fakes.AlwaysVisible };
});

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ K8s: { ResourceClasses: { Pod: {} } } }));

vi.mock('../../resources/kafka', () => ({
  Kafka: {
    useGet: (...args: unknown[]) => {
      state.useGet(...args);
      return [state.kafka, null];
    },
  },
}));

const REQUESTED = { 'strimzi.io/manual-rolling-update': 'true' };

function pod(name: string, annotations?: Record<string, string>) {
  const fake = new FakeResource(
    { kind: 'Pod', metadata: { name, namespace: 'prod', annotations } },
    'west'
  );
  return fake as unknown as Pod & FakeResource;
}

const pool = new FakeResource(
  { kind: 'KafkaNodePool', metadata: { name: 'brokers', namespace: 'prod' } },
  'west',
  { kafkaClusterName: 'main' }
) as unknown as KafkaNodePool;

const onDone = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  state.kafka = { reconciliationPaused: false };
});

const dialog = (title: string) => screen.getByRole('dialog', { name: title });
const confirm = (title: string) =>
  fireEvent.click(within(dialog(title)).getByRole('button', { name: 'Restart' }));

describe('RestartPoolButton', () => {
  it('annotates every pod of the pool not yet waiting for a restart, after a confirmation', async () => {
    const pods = [pod('main-brokers-0'), pod('main-brokers-1', REQUESTED), pod('main-brokers-2')];
    render(<RestartPoolButton pool={pool} pods={pods} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart pods' }));
    expect(within(dialog('Restart node pool')).getByText(/Restart the 2 pods/)).toBeTruthy();
    expect(pods[0].patch).not.toHaveBeenCalled();
    confirm('Restart node pool');

    const patch = { metadata: { annotations: REQUESTED } };
    await waitFor(() => expect(pods[2].patch).toHaveBeenCalledWith(patch));
    expect(pods[0].patch).toHaveBeenCalledWith(patch);
    expect(pods[1].patch).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith({
      message: 'Restart of 2 pods of node pool "brokers" requested',
      type: 'success',
    });
  });

  it('stays disabled while every pod still waits for its restart', () => {
    const pods = [pod('main-brokers-0', REQUESTED)];
    render(<RestartPoolButton pool={pool} pods={pods} onDone={onDone} />);

    const button = screen.getByRole('button', { name: 'Restart requested' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('shows nothing until the pool has pods', () => {
    const { container } = render(<RestartPoolButton pool={pool} pods={null} onDone={onDone} />);
    expect(container.textContent).toBe('');
  });

  it('says how many pods it reached when some patches fail', async () => {
    const pods = [pod('main-brokers-0'), pod('main-brokers-1')];
    pods[1].patch.mockRejectedValue(new Error('pods "main-brokers-1" is forbidden'));
    render(<RestartPoolButton pool={pool} pods={pods} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart pods' }));
    confirm('Restart node pool');

    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith({
        message: 'Restart requested for 1 of 2 pods: pods "main-brokers-1" is forbidden',
        type: 'error',
      })
    );
  });

  it('warns when reconciliation of the Kafka cluster is paused', () => {
    state.kafka = { reconciliationPaused: true };
    render(<RestartPoolButton pool={pool} pods={[pod('main-brokers-0')]} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart pods' }));

    expect(within(dialog('Restart node pool')).getByText(/is paused/)).toBeTruthy();
    expect(state.useGet).toHaveBeenCalledWith('main', 'prod', { cluster: 'west' });
  });

  it('reads the Kafka cluster only once the dialog opens', () => {
    render(<RestartPoolButton pool={pool} pods={[pod('main-brokers-0')]} onDone={onDone} />);
    expect(state.useGet).not.toHaveBeenCalled();
  });
});

describe('RestartPodButton', () => {
  it('annotates only that pod, after a confirmation', async () => {
    const target = pod('main-brokers-1');
    render(<RestartPodButton pod={target} kafkaName="main" onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart main-brokers-1' }));
    expect(screen.queryByText(/is paused/)).toBeNull();
    confirm('Restart pod');

    await waitFor(() =>
      expect(target.patch).toHaveBeenCalledWith({ metadata: { annotations: REQUESTED } })
    );
    expect(onDone).toHaveBeenCalledWith({
      message: 'Restart of pod "main-brokers-1" requested',
      type: 'success',
    });
  });

  it('stays disabled until the operator has restarted the pod', () => {
    render(
      <RestartPodButton pod={pod('main-brokers-1', REQUESTED)} kafkaName="main" onDone={onDone} />
    );
    const button = screen.getByRole('button', {
      name: 'Restart main-brokers-1',
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Restart requested');
  });

  it('reports the error when the patch is refused', async () => {
    const target = pod('main-brokers-1');
    target.patch.mockRejectedValue(new Error('forbidden'));
    render(<RestartPodButton pod={target} kafkaName="main" onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart main-brokers-1' }));
    confirm('Restart pod');

    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith({ message: 'forbidden', type: 'error' })
    );
  });
});
