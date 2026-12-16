import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { mirrorMakerConnectors, type ConnectorStatus } from '../utils/mirrorMaker2';
import { KafkaMirrorMaker2List } from './KafkaMirrorMaker2List';

const state = vi.hoisted(() => ({ items: [] as unknown[] }));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    ResourceListView: fakes.fakeListView(() => state.items as FakeResource[]),
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  };
});

// The Kafka cluster in view: `cc` in namespace prod.
vi.mock('../resources/kafka', () => ({
  Kafka: {
    useList: () => [[{ cluster: 'east', metadata: { name: 'cc', namespace: 'prod' } }], null],
  },
}));

vi.mock('../resources/kafkaMirrorMaker2', () => ({ KafkaMirrorMaker2: {} }));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

function mirrorMaker(name: string, connectors?: ConnectorStatus[]) {
  const json = { kind: 'KafkaMirrorMaker2', metadata: { name, namespace: 'prod' } };
  return new FakeResource(json, 'east', {
    readyStatus: 'True',
    target: { alias: 'dr', bootstrapServers: 'cc-kafka-bootstrap:9092' },
    mirrors: [{ source: { alias: 'ext', bootstrapServers: 'kafka.example.com:9092' } }],
    connectors: mirrorMakerConnectors({ status: { connectors } }),
  });
}

beforeEach(() => {
  state.items = [];
});

describe('KafkaMirrorMaker2List', () => {
  it('names the Kafka cluster it writes to, and the alias of one outside Kubernetes', () => {
    state.items = [mirrorMaker('to-dr')];
    render(<KafkaMirrorMaker2List />);
    const row = screen.getByRole('row', { name: 'to-dr on east' });

    // Reads from the external `ext`, writes to the Kafka cluster `cc`.
    expect(within(row).getByText('ext')).toBeTruthy();
    expect(within(row).getByText('cc').tagName).toBe('A');
  });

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
