import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientsSection } from './Clients';

interface Query {
  cluster?: string;
  namespace?: string;
}

const { state, fakeList, resource } = vi.hoisted(() => {
  const state = {
    /** Whether the user may list clients in every namespace. */
    allowedEverywhere: true,
    queries: [] as Query[],
  };
  type Item = { metadata: { namespace: string } };
  /** A list hook that refuses a query for every namespace when the user may not. */
  const fakeList = (items: Item[]) => ({
    useList: (query: Query) => {
      state.queries.push(query);
      if (query.namespace === undefined) {
        return state.allowedEverywhere ? [items, null] : [null, { status: 403, message: 'no' }];
      }
      return [items.filter(item => item.metadata.namespace === query.namespace), null];
    },
  });
  const resource = (name: string, namespace: string, extra: object) => ({
    cluster: 'east',
    metadata: { name, namespace },
    readyStatus: 'True',
    ...extra,
  });
  return { state, fakeList, resource };
});

const kafka = { cluster: 'east', metadata: { name: 'main', namespace: 'prod' } };

vi.mock('../../resources/kafkaConnect', () => ({
  KafkaConnect: fakeList([
    resource('etl', 'apps', { bootstrapServers: 'main-kafka-bootstrap.prod.svc:9092' }),
  ]),
}));
// The connectors of `etl` tell which way it moves data.
vi.mock('../../resources/kafkaConnector', () => ({
  KafkaConnector: fakeList([
    resource('orders-in', 'apps', { connectClusterName: 'etl', connectorType: 'source' }),
    resource('orders-out', 'apps', { connectClusterName: 'etl', connectorType: 'sink' }),
  ]),
}));
vi.mock('../../resources/kafkaMirrorMaker2', () => ({
  KafkaMirrorMaker2: fakeList([
    resource('to-dr', 'prod', {
      target: { alias: 'dr', bootstrapServers: 'dr:9092' },
      mirrors: [{ source: { alias: 'main', bootstrapServers: 'main-kafka-bootstrap:9092' } }],
    }),
  ]),
}));
vi.mock('../../resources/kafkaBridge', () => ({
  KafkaBridge: fakeList([
    resource('http', 'prod', {
      bootstrapServers: 'main-kafka-bootstrap:9092',
      producerEnabled: true,
      consumerEnabled: false,
    }),
  ]),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return {
    SectionBox: fakes.FakeSectionBox,
    SimpleTable: fakes.FakeSimpleTable,
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  };
});

beforeEach(() => {
  state.allowedEverywhere = true;
  state.queries = [];
});

const rows = () =>
  within(screen.getByRole('region', { name: 'Clients' }))
    .getAllByRole('row')
    .map(row => [...row.querySelectorAll('td')].slice(0, 5).map(td => td.textContent));

describe('ClientsSection', () => {
  it('lists the clients of every namespace, and which way each moves data', () => {
    render(<ClientsSection kafka={kafka as never} />);

    expect(rows()).toEqual([
      ['etl', 'apps', 'Connect', 'Reads from and writes to', '1 source, 1 sink (2 connectors)'],
      ['to-dr', 'prod', 'MirrorMaker 2', 'Reads from', 'source'],
      ['http', 'prod', 'Bridge', 'Writes to', 'producer'],
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("reads the Kafka cluster's namespace when the user may not list every one", () => {
    state.allowedEverywhere = false;
    render(<ClientsSection kafka={kafka as never} />);

    expect(state.queries).toContainEqual({ cluster: 'east', namespace: 'prod' });
    expect(screen.getByRole('alert').textContent).toMatch(/Only clients in namespace prod/);
    // The Connect cluster in another namespace is out of reach.
    expect(rows().map(row => row[0])).toEqual(['to-dr', 'http']);
  });
});
