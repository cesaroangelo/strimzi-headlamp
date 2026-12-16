import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { mirrorMakerConnectors, type ConnectorStatus } from '../utils/mirrorMaker2';
import { KafkaMirrorMaker2List } from './KafkaMirrorMaker2List';

const state = vi.hoisted(() => ({ items: [] as unknown[] }));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return { ResourceListView: fakes.fakeListView(() => state.items as FakeResource[]) };
});

vi.mock('../resources/kafkaMirrorMaker2', () => ({ KafkaMirrorMaker2: {} }));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

function mirrorMaker(name: string, connectors?: ConnectorStatus[]) {
  const json = { kind: 'KafkaMirrorMaker2', metadata: { name, namespace: 'prod' } };
  return new FakeResource(json, 'east', {
    readyStatus: 'True',
    connectors: mirrorMakerConnectors({ status: { connectors } }),
  });
}

beforeEach(() => {
  state.items = [];
});

describe('KafkaMirrorMaker2List', () => {
  it('shows how many connectors run, and how many failed', () => {
    state.items = [
      mirrorMaker('healthy', [{ name: 'a', connector: { state: 'RUNNING' } }]),
      mirrorMaker('broken', [
        { name: 'a', connector: { state: 'RUNNING' } },
        { name: 'b', connector: { state: 'RUNNING' }, tasks: [{ id: 0, state: 'FAILED' }] },
      ]),
      mirrorMaker('starting'),
    ];
    render(<KafkaMirrorMaker2List />);
    const row = (name: string) => screen.getByRole('row', { name: `${name} on east` });

    expect(row('healthy').textContent).toContain('1/1 running');
    expect(row('healthy').textContent).not.toContain('failed');
    expect(row('broken').textContent).toContain('2/2 running');
    expect(within(row('broken')).getByText('1 failed')).toBeTruthy();
    expect(row('starting').textContent).toContain('-');
  });
});
