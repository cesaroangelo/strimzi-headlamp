import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../../testing/fakes';
import type { Kafka } from '../../resources/kafka';
import { PauseButton } from './Reconciliation';

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return { AuthVisible: fakes.AlwaysVisible };
});

vi.mock('../../resources/kafka', () => ({ Kafka: {} }));

function kafka(reconciliationPaused: boolean) {
  const fake = new FakeResource(
    { kind: 'Kafka', metadata: { name: 'main', namespace: 'prod' } },
    'west',
    { reconciliationPaused }
  );
  return fake as unknown as Kafka & FakeResource;
}

const onDone = vi.fn();
beforeEach(() => vi.clearAllMocks());

const confirm = (title: string, label: string) =>
  fireEvent.click(
    within(screen.getByRole('dialog', { name: title })).getByRole('button', { name: label })
  );

describe('PauseButton', () => {
  it('pauses reconciliation, after a confirmation', async () => {
    const main = kafka(false);
    render(<PauseButton kafka={main} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pause reconciliation' }));
    expect(screen.getByText(/renews no certificates/)).toBeTruthy();
    expect(main.patch).not.toHaveBeenCalled();
    confirm('Pause reconciliation', 'Pause');

    await waitFor(() =>
      expect(main.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/pause-reconciliation': 'true' } },
      })
    );
    expect(onDone).toHaveBeenCalledWith({
      message: 'Reconciliation of "main" paused',
      type: 'success',
    });
  });

  it('resumes by removing the annotation', async () => {
    const main = kafka(true);
    render(<PauseButton kafka={main} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Resume reconciliation' }));
    expect(screen.getByText(/This can restart pods/)).toBeTruthy();
    confirm('Resume reconciliation', 'Resume');

    await waitFor(() =>
      expect(main.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'strimzi.io/pause-reconciliation': null } },
      })
    );
  });

  it('sends nothing when the confirmation is cancelled', () => {
    const main = kafka(false);
    render(<PauseButton kafka={main} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pause reconciliation' }));
    confirm('Pause reconciliation', 'Cancel');

    expect(main.patch).not.toHaveBeenCalled();
  });

  it('reports the error when the patch is refused', async () => {
    const main = kafka(false);
    main.patch.mockRejectedValue(new Error('forbidden'));
    render(<PauseButton kafka={main} onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pause reconciliation' }));
    confirm('Pause reconciliation', 'Pause');

    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith({ message: 'forbidden', type: 'error' })
    );
  });
});
