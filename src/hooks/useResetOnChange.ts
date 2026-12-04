import React from 'react';

/**
 * Calls `reset` when `value` changes, during the render, as React advises for
 * state that follows a prop. An effect would run only after the render, so a
 * dialog would show the state of its previous opening for one frame. `reset`
 * may only set the state of the calling component.
 * @see https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useResetOnChange<T>(value: T, reset: (value: T) => void): void {
  const [seen, setSeen] = React.useState<{ value: T } | null>(null);
  if (seen === null || !Object.is(seen.value, value)) {
    setSeen({ value });
    reset(value);
  }
}
