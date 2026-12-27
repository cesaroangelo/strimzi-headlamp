import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toast } from './Toast';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Toast', () => {
  it.each([
    ['success', 1],
    ['error', 0],
  ] as const)('of type %s closes on its own %i time(s)', (type, times) => {
    const onClose = vi.fn();
    render(<Toast toast={{ message: 'Done', type }} onClose={onClose} />);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onClose).toHaveBeenCalledTimes(times);
  });
});
