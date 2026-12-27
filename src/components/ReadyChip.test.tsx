import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ReadyLike } from '../utils/readyChip';
import { ReadyChip, ReadyStatus } from './ReadyChip';

const failed: ReadyLike = {
  metadata: {},
  status: { conditions: [{ type: 'NotReady', status: 'True', message: 'No such cluster' }] },
};
const ready: ReadyLike = {
  metadata: {},
  status: { conditions: [{ type: 'Ready', status: 'True' }] },
};

describe('ReadyChip', () => {
  it('tells on hover why the resource is not ready', async () => {
    render(<ReadyChip resource={failed} />);
    expect(screen.queryByText('No such cluster')).toBeNull();

    fireEvent.mouseOver(screen.getByText('Not ready'));
    expect((await screen.findByRole('tooltip')).textContent).toBe('No such cluster');
  });
});

describe('ReadyStatus', () => {
  it('shows the reason under the chip', () => {
    render(<ReadyStatus resource={failed} />);
    expect(screen.getByText('Not ready')).toBeTruthy();
    expect(screen.getByText('No such cluster')).toBeTruthy();
  });

  it('shows the chip alone for a resource that is ready', () => {
    const { container } = render(<ReadyStatus resource={ready} />);
    expect(container.textContent).toBe('Ready');
  });
});
