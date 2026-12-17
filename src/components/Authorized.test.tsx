import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Authorized, type Checkable } from './Authorized';

let counter = 0;

/** A topic in its own namespace, unique per test so the shared cache starts empty. */
function topic(namespace: string, allowed: boolean | Error, cluster = 'east'): Checkable {
  counter += 1;
  return {
    cluster,
    jsonData: {
      apiVersion: 'kafka.strimzi.io/v1',
      kind: 'KafkaTopic',
      metadata: { name: `orders-${counter}`, namespace },
    },
    getAuthorization: vi.fn(async () => {
      if (allowed instanceof Error) throw allowed;
      return { status: { allowed } };
    }),
  };
}

/** The same topic name in two places, each with its own answer. */
function sameName(a: Checkable, b: Checkable) {
  b.jsonData!.metadata!.name = a.jsonData!.metadata!.name;
}

describe('Authorized', () => {
  it('shows its children only when allowed', async () => {
    render(
      <>
        <Authorized item={topic('team-a', true)} authVerb="patch">
          <button>Edit</button>
        </Authorized>
        <Authorized item={topic('team-a', false)} authVerb="delete">
          <button>Delete</button>
        </Authorized>
      </>
    );
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('checks a name in two namespaces separately', async () => {
    const allowed = topic('team-a', true);
    const denied = topic('team-b', false);
    sameName(allowed, denied);
    render(
      <>
        <Authorized item={allowed} authVerb="patch">
          <button>Edit team-a</button>
        </Authorized>
        <Authorized item={denied} authVerb="patch">
          <button>Edit team-b</button>
        </Authorized>
      </>
    );
    expect(await screen.findByRole('button', { name: 'Edit team-a' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit team-b' })).toBeNull();
    expect(denied.getAuthorization).toHaveBeenCalledWith('patch');
  });

  it('checks a name in two clusters separately', async () => {
    const allowed = topic('team-a', true, 'east');
    const denied = topic('team-a', false, 'west');
    sameName(allowed, denied);
    render(
      <>
        <Authorized item={denied} authVerb="patch">
          <button>Edit west</button>
        </Authorized>
        <Authorized item={allowed} authVerb="patch">
          <button>Edit east</button>
        </Authorized>
      </>
    );
    expect(await screen.findByRole('button', { name: 'Edit east' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit west' })).toBeNull();
  });

  it('hides its children when the check fails or there is no item', async () => {
    const failing = topic('team-a', new Error('boom'));
    render(
      <>
        <Authorized item={failing} authVerb="patch">
          <button>Edit</button>
        </Authorized>
        <Authorized item={null} authVerb="patch">
          <button>Delete</button>
        </Authorized>
      </>
    );
    await vi.waitFor(() => expect(failing.getAuthorization).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('shows a known answer at once when mounted again', async () => {
    const item = topic('team-a', true);
    const first = render(
      <Authorized item={item} authVerb="patch">
        <button>Edit</button>
      </Authorized>
    );
    await screen.findByRole('button', { name: 'Edit' });
    first.unmount();
    render(
      <Authorized item={item} authVerb="patch">
        <button>Edit</button>
      </Authorized>
    );
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(item.getAuthorization).toHaveBeenCalledTimes(1);
  });
});
