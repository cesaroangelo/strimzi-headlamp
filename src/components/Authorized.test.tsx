import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Authorized, useCreatableTargets, type Checkable, type CreatableClass } from './Authorized';
import type { KafkaClusterRef } from '../utils/clusters';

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

/** A resource class that may be created where `allowed` says. */
function resourceClass(allowed: (namespace?: string, cluster?: string) => boolean) {
  counter += 1;
  return {
    kind: `Topic${counter}`,
    apiVersion: 'kafka.strimzi.io/v1',
    getAuthorization: vi.fn(
      async (_verb: string, attrs?: { namespace?: string }, cluster?: string) => ({
        status: { allowed: allowed(attrs?.namespace, cluster) },
      })
    ),
  } satisfies CreatableClass;
}

const kafka = (cluster: string, namespace: string, name: string): KafkaClusterRef => ({
  cluster,
  metadata: { namespace, name },
});

function Targets(props: { resourceClass: CreatableClass; clusters: KafkaClusterRef[] | null }) {
  const { targets, canCreate } = useCreatableTargets(props.resourceClass, props.clusters);
  const names = targets.map(t => `${t.cluster}/${t.metadata.namespace}/${t.metadata.name}`);
  return <output>{`${canCreate ? 'create' : 'no create'}: ${names.join(',')}`}</output>;
}

describe('useCreatableTargets', () => {
  const clusters = [
    kafka('east', 'team-a', 'a1'),
    kafka('east', 'team-a', 'a2'),
    kafka('east', 'team-b', 'b1'),
    kafka('west', 'team-a', 'w1'),
  ];

  it('keeps the Kafka clusters whose namespace allows creating, asking once per namespace', async () => {
    const cls = resourceClass((ns, cluster) => ns === 'team-a' && cluster === 'east');
    render(<Targets resourceClass={cls} clusters={clusters} />);

    expect(await screen.findByText('create: east/team-a/a1,east/team-a/a2')).toBeTruthy();
    expect(cls.getAuthorization).toHaveBeenCalledTimes(3);
    expect(cls.getAuthorization).toHaveBeenCalledWith('create', { namespace: 'team-b' }, 'east');
    expect(cls.getAuthorization).toHaveBeenCalledWith('create', { namespace: 'team-a' }, 'west');
  });

  it('offers no Create when no namespace allows it', async () => {
    const cls = resourceClass(() => false);
    render(<Targets resourceClass={cls} clusters={clusters} />);

    await vi.waitFor(() => expect(cls.getAuthorization).toHaveBeenCalledTimes(3));
    expect(screen.getByText('no create:')).toBeTruthy();
  });

  it('offers no Create while the Kafka clusters load, and Create with none at all', () => {
    const cls = resourceClass(() => true);
    const { rerender } = render(<Targets resourceClass={cls} clusters={null} />);
    expect(screen.getByText('no create:')).toBeTruthy();

    rerender(<Targets resourceClass={cls} clusters={[]} />);
    expect(screen.getByText('create:')).toBeTruthy();
    expect(cls.getAuthorization).not.toHaveBeenCalled();
  });
});
