import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeResource } from '../../testing/fakes';
import {
  mirrorMakerConnectors,
  mirrorMakerGroupId,
  mirrorMakerMirrors,
  mirrorMakerTarget,
  type MirrorMaker2Like,
} from '../../utils/mirrorMaker2';
import { KafkaMirrorMaker2Detail } from './Detail';

const state = vi.hoisted(() => ({ item: null as unknown }));

interface Row {
  name: string;
  value: React.ReactNode;
}

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../../testing/fakes')>('../../testing/fakes');
  return {
    // Renders what the page gives it for the item, as Headlamp's grid does.
    DetailsGrid: ({
      extraInfo,
      extraSections,
    }: {
      extraInfo: (item: unknown) => Row[];
      extraSections: (item: unknown) => Array<{ id: string; section: React.ReactNode }>;
    }) => (
      <div>
        {extraInfo(state.item).map(row => (
          <div key={row.name} aria-label={row.name}>
            {row.value}
          </div>
        ))}
        {extraSections(state.item).map(s => (
          <div key={s.id}>{s.section}</div>
        ))}
      </div>
    ),
    SectionBox: fakes.FakeSectionBox,
    SimpleTable: fakes.FakeSimpleTable,
    ConditionsSection: () => null,
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  };
});

// The target is a Kafka cluster in view; the source is not.
vi.mock('../../resources/kafka', () => ({
  Kafka: {
    useList: () => [
      [{ cluster: 'east', metadata: { name: 'strimzi-demo-cc', namespace: 'prod' } }],
      null,
    ],
  },
}));

vi.mock('../../resources/kafkaMirrorMaker2', () => ({ KafkaMirrorMaker2: {} }));
vi.mock('react-router-dom', () => ({ useParams: () => ({}) }));

/** The older shape, with a failed task: what a 0.x cluster serves. */
const json: MirrorMaker2Like = {
  spec: {
    connectCluster: 'cc',
    clusters: [
      { alias: 'kraft', bootstrapServers: 'kraft-kafka-bootstrap:9092' },
      {
        alias: 'cc',
        bootstrapServers: 'strimzi-demo-cc-kafka-bootstrap:9092',
        config: { 'group.id': 'g' },
      },
    ],
    mirrors: [{ sourceCluster: 'kraft', targetCluster: 'cc', sourceConnector: {} }],
  },
  status: {
    connectors: [
      {
        name: 'kraft->cc.MirrorSourceConnector',
        connector: { state: 'RUNNING' },
        tasks: [{ id: 0, state: 'FAILED', trace: 'TimeoutException' }],
      },
    ],
  },
};

state.item = new FakeResource(
  { kind: 'KafkaMirrorMaker2', metadata: { name: 'kraft-to-cc', namespace: 'prod' } },
  'east',
  {
    version: 'N/A',
    replicas: 3,
    readyStatus: 'True',
    target: mirrorMakerTarget(json),
    groupId: mirrorMakerGroupId(json),
    mirrors: mirrorMakerMirrors(json),
    connectors: mirrorMakerConnectors(json),
  }
);

describe('KafkaMirrorMaker2Detail', () => {
  it('shows the target, the mirrors and the connectors of the older API shape', () => {
    render(<KafkaMirrorMaker2Detail />);

    // A cluster in view is a link; one that is not shows its alias and servers.
    expect(screen.getByLabelText('Writes to').textContent).toBe('strimzi-demo-cc');
    expect(screen.getByLabelText('Reads from').textContent).toBe(
      'kraft (kraft-kafka-bootstrap:9092)'
    );
    expect(screen.getByLabelText('Connect group').textContent).toBe('g');

    const mirrors = screen.getByRole('region', { name: 'Mirrors' });
    expect(within(mirrors).getByText('kraft')).toBeTruthy();
    expect(within(mirrors).getByText('Source (running)')).toBeTruthy();
    // Kafka copies every topic and group when the mirror names none.
    expect(within(mirrors).getAllByText('.* (default)')).toHaveLength(2);

    const connectors = screen.getByRole('region', { name: 'Connectors' });
    expect(within(connectors).getByText('1 (1 failed)')).toBeTruthy();
  });

  it('shows the error of a failed task on request', () => {
    render(<KafkaMirrorMaker2Detail />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Show errors of kraft->cc.MirrorSourceConnector' })
    );

    const dialog = screen.getByRole('dialog', {
      name: 'Errors of kraft->cc.MirrorSourceConnector',
    });
    expect(dialog.textContent).toContain('Task 0:');
    expect(dialog.textContent).toContain('TimeoutException');
  });
});
