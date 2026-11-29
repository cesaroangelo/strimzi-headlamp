import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { ResourceEditor } from './ResourceEditor';

// Monaco does not run in the test DOM; a textarea is enough to edit the text.
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea aria-label="Editor" value={value} onChange={e => onChange(e.target.value)} />
  ),
}));

const pool = () =>
  new FakeResource(
    {
      kind: 'KafkaNodePool',
      metadata: { name: 'brokers', namespace: 'prod' },
      spec: { replicas: 3 },
    },
    'west'
  );

const editor = () => screen.getByLabelText('Editor') as HTMLTextAreaElement;

describe('ResourceEditor', () => {
  it('shows the resource as JSON', () => {
    render(<ResourceEditor resource={pool()} onClose={() => {}} />);

    expect(screen.getByRole('dialog', { name: 'Edit KafkaNodePool brokers' })).toBeTruthy();
    expect(JSON.parse(editor().value).spec).toEqual({ replicas: 3 });
  });

  it('saves through the resource, so the change goes to its own cluster', async () => {
    const resource = pool();
    const onClose = vi.fn();
    const onSaved = vi.fn();
    render(<ResourceEditor resource={resource} onClose={onClose} onSaved={onSaved} />);

    const edited = { ...resource.jsonData, spec: { replicas: 5 } };
    fireEvent.change(editor(), { target: { value: JSON.stringify(edited) } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(resource.update).toHaveBeenCalledWith(edited));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSaved).toHaveBeenCalledWith(resource);
  });

  it('refuses invalid JSON without calling the API', () => {
    const resource = pool();
    render(<ResourceEditor resource={resource} onClose={() => {}} />);

    fireEvent.change(editor(), { target: { value: '{ not json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText(/^Invalid JSON/)).toBeTruthy();
    expect(resource.update).not.toHaveBeenCalled();
  });

  it('keeps the editor open and shows the reason when the save is refused', async () => {
    const resource = pool();
    resource.update.mockRejectedValue(new Error('the object has been modified'));
    const onClose = vi.fn();
    render(<ResourceEditor resource={resource} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Could not save: the object has been modified')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders nothing while closed', () => {
    render(<ResourceEditor resource={null} onClose={() => {}} />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
