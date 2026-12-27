import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';

const show = (confirmColor?: ConfirmDialogProps['confirmColor']) =>
  render(
    <ConfirmDialog
      open
      title="Sure?"
      confirmLabel="Do it"
      confirmColor={confirmColor}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    >
      Really?
    </ConfirmDialog>
  );

describe('ConfirmDialog', () => {
  it.each([
    ['error', 'Cancel'],
    ['warning', 'Do it'],
    [undefined, 'Do it'],
  ] as const)('with the colour %s, puts the focus on %s', (color, focused) => {
    show(color);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: focused }));
  });
});
