import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../../testing/fakes';
import type { KafkaConnector } from '../../resources/kafkaConnector';
import { RestartButton } from './RestartButton';
import { TasksSection } from './TasksSection';

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return {
    SectionBox: fakes.FakeSectionBox,
    SimpleTable: fakes.FakeSimpleTable,
  };
});

vi.mock('../Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return { Authorized: fakes.AlwaysVisible };
});

interface Options {
  desiredState?: string;
  restartRequested?: boolean;
  taskRestartRequested?: number;
  tasks?: Array<{ id?: number; state?: string; worker_id?: string; trace?: string }>;
}

function connector(options: Options = {}) {
  const fake = new FakeResource(
    { kind: 'KafkaConnector', metadata: { name: 'sink', namespace: 'prod' } },
    'west',
    {
      desiredState: 'running',
      restartRequested: false,
      taskRestartRequested: undefined,
      tasks: [],
      ...options,
    }
  );
  return fake as unknown as KafkaConnector & FakeResource;
}

const onDone = vi.fn();
beforeEach(() => vi.clearAllMocks());

const confirm = (title: string) =>
  fireEvent.click(
    within(screen.getByRole('dialog', { name: title })).getByRole('button', { name: 'Restart' })
  );

describe('RestartButton', () => {
  it('asks the operator to restart the connector, after a confirmation', async () => {
    const sink = connector();
    render(<RestartButton connector={sink} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(sink.patch).not.toHaveBeenCalled();
    confirm('Restart connector');

    await waitFor(() =>
      expect(sink.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/restart': 'true' } },
      })
    );
    expect(onDone).toHaveBeenCalledWith({
      message: 'Restart of connector "sink" requested',
      type: 'success',
    });
  });

  it('restarts one task with the task annotation', async () => {
    const sink = connector();
    render(<RestartButton connector={sink} taskId={2} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart task 2' }));
    confirm('Restart task');

    await waitFor(() =>
      expect(sink.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/restart-task': '2' } },
      })
    );
  });

  it('does nothing when the user cancels', () => {
    const sink = connector();
    render(<RestartButton connector={sink} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(sink.patch).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('reports the API error', async () => {
    const sink = connector();
    sink.patch.mockRejectedValue(new Error('forbidden'));
    render(<RestartButton connector={sink} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    confirm('Restart connector');

    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith({ message: 'forbidden', type: 'error' })
    );
  });

  it('is disabled while the operator has not handled the last request', () => {
    render(<RestartButton connector={connector({ restartRequested: true })} onDone={onDone} />);

    const button = screen.getByRole('button', { name: 'Restart requested' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('tells a pending task restart apart from other tasks, including task 0', () => {
    const sink = connector({ taskRestartRequested: 0 });
    render(
      <>
        <RestartButton connector={sink} taskId={0} onDone={onDone} />
        <RestartButton connector={sink} taskId={1} onDone={onDone} />
      </>
    );

    expect(
      (screen.getByRole('button', { name: 'Restart task 0' }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Restart task 1' }) as HTMLButtonElement).disabled
    ).toBe(false);
  });

  it.each(['paused', 'stopped'])('is hidden for a %s connector', desiredState => {
    render(<RestartButton connector={connector({ desiredState })} onDone={onDone} />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TasksSection', () => {
  const tasks = [
    { id: 0, state: 'RUNNING', worker_id: '10.0.0.1:8083' },
    {
      id: 1,
      state: 'FAILED',
      worker_id: '10.0.0.2:8083',
      trace: 'org.apache.kafka.ConnectException: boom',
    },
  ];

  it('lists each task with its state and worker', () => {
    render(<TasksSection connector={connector({ tasks })} onDone={onDone} />);

    expect(screen.getByText('running')).toBeTruthy();
    expect(screen.getByText('failed')).toBeTruthy();
    expect(screen.getByText('10.0.0.2:8083')).toBeTruthy();
  });

  it('shows the error of a failed task on request', () => {
    render(<TasksSection connector={connector({ tasks })} onDone={onDone} />);

    expect(screen.queryByText(/ConnectException/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show error of task 1' }));

    const dialog = screen.getByRole('dialog', { name: 'Error of task 1' });
    expect(within(dialog).getByText('org.apache.kafka.ConnectException: boom')).toBeTruthy();
  });

  it('offers the error button only for tasks that report one', () => {
    render(<TasksSection connector={connector({ tasks })} onDone={onDone} />);

    expect(screen.getAllByRole('button', { name: /Show error/ })).toHaveLength(1);
  });

  it('restarts the task of the row', async () => {
    const sink = connector({ tasks });
    render(<TasksSection connector={sink} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Restart task 1' }));
    confirm('Restart task');

    await waitFor(() =>
      expect(sink.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/restart-task': '1' } },
      })
    );
  });

  it('says so when Kafka Connect reports no task', () => {
    render(<TasksSection connector={connector()} onDone={onDone} />);

    expect(screen.getByText('No tasks reported by Kafka Connect yet.')).toBeTruthy();
  });
});
