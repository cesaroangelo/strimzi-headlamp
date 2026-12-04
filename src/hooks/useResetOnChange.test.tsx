import React from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useResetOnChange } from './useResetOnChange';

/** A dialog's "submitted" flag, which each opening starts again from false. */
function Probe({ open, painted }: { open: boolean; painted: Array<[boolean, boolean]> }) {
  const [submitted, setSubmitted] = React.useState(false);
  useResetOnChange(open, isOpen => {
    if (isOpen) setSubmitted(false);
  });
  // What reached the screen, at each commit.
  React.useLayoutEffect(() => {
    painted.push([open, submitted]);
  });
  return <button onClick={() => setSubmitted(true)}>submit</button>;
}

describe('useResetOnChange', () => {
  it('never paints the state of the previous opening', () => {
    const painted: Array<[boolean, boolean]> = [];
    const { getByRole, rerender } = render(<Probe open painted={painted} />);
    act(() => getByRole('button').click());
    rerender(<Probe open={false} painted={painted} />);

    painted.length = 0;
    rerender(<Probe open painted={painted} />);

    expect(painted).toEqual([[true, false]]);
  });

  it('leaves the state alone while the value stays the same', () => {
    const painted: Array<[boolean, boolean]> = [];
    const { getByRole, rerender } = render(<Probe open painted={painted} />);
    act(() => getByRole('button').click());

    rerender(<Probe open painted={painted} />);

    expect(painted.at(-1)).toEqual([true, true]);
  });
});
