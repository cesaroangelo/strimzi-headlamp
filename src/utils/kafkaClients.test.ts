import { describe, expect, it } from 'vitest';
import {
  bridgeDirection,
  connectDirection,
  formatDirection,
  kafkaClients,
  type ConnectorOfClient,
} from './kafkaClients';

const kafka = { cluster: 'east', metadata: { name: 'main', namespace: 'prod' } };
const BOOTSTRAP = 'main-kafka-bootstrap.prod.svc:9092';
const OTHER = 'other-kafka-bootstrap.prod.svc:9092';

const placed = (name: string, cluster = 'east') => ({
  cluster,
  metadata: { name, namespace: 'apps' },
});
const connect = (name: string, bootstrapServers: string, cluster?: string) => ({
  ...placed(name, cluster),
  bootstrapServers,
});
const bridge = (name: string, producerEnabled = true, consumerEnabled = true) => ({
  ...connect(name, BOOTSTRAP),
  producerEnabled,
  consumerEnabled,
});
const mirrorMaker = (name: string, target: string, sources: string[]) => ({
  ...placed(name),
  target: { alias: 't', bootstrapServers: target },
  mirrors: sources.map(s => ({ source: { alias: 's', bootstrapServers: s }, connectors: [] })),
});
const connector = (connectClusterName: string, connectorType?: string): ConnectorOfClient => ({
  ...placed(`${connectClusterName}-${connectorType}`),
  connectClusterName,
  connectorType,
});

describe('kafkaClients', () => {
  it('finds each client by its bootstrap servers, with the way it moves data', () => {
    const clients = kafkaClients(kafka, {
      connects: [connect('etl', BOOTSTRAP), connect('elsewhere', OTHER)],
      mirrorMakers: [
        mirrorMaker('from-main', OTHER, [BOOTSTRAP]),
        mirrorMaker('to-main', BOOTSTRAP, [OTHER]),
        mirrorMaker('within', BOOTSTRAP, [OTHER, BOOTSTRAP]),
        mirrorMaker('unrelated', OTHER, [OTHER]),
      ],
      bridges: [bridge('http')],
      connectors: [
        connector('etl', 'source'),
        connector('etl', 'sink'),
        connector('elsewhere', 'sink'),
      ],
    });

    expect(
      clients.map(c => [c.resource.metadata.name, c.kind, formatDirection(c.direction), c.detail])
    ).toEqual([
      ['etl', 'Connect', 'Reads from and writes to', '1 source, 1 sink (2 connectors)'],
      ['from-main', 'MirrorMaker 2', 'Reads from', 'source'],
      ['to-main', 'MirrorMaker 2', 'Writes to', 'target'],
      ['within', 'MirrorMaker 2', 'Reads from and writes to', 'source and target'],
      ['http', 'Bridge', 'Reads from and writes to', 'producer and consumer'],
    ]);
  });

  it('counts only the connectors of the Connect cluster, on its Kubernetes cluster', () => {
    const [client] = kafkaClients(kafka, {
      connects: [connect('etl', BOOTSTRAP)],
      mirrorMakers: [],
      bridges: [],
      connectors: [connector('etl', 'source'), { ...connector('etl', 'sink'), cluster: 'west' }],
    });
    expect(client.detail).toBe('1 source (1 connector)');
  });

  it('ignores clients on another Kubernetes cluster', () => {
    const clients = kafkaClients(kafka, {
      connects: [connect('etl', BOOTSTRAP, 'west')],
      mirrorMakers: [],
      bridges: [],
      connectors: [],
    });
    expect(clients).toEqual([]);
  });

  it('finds none while the lists load', () => {
    const lists = { connects: null, mirrorMakers: null, bridges: null, connectors: null };
    expect(kafkaClients(kafka, lists)).toEqual([]);
  });
});

describe('connectDirection', () => {
  it('reads with sink connectors and writes with source connectors', () => {
    expect(connectDirection(['source', 'source'])).toEqual({
      direction: { reads: false, writes: true },
      detail: '2 source (2 connectors)',
    });
    expect(connectDirection(['SINK'])).toEqual({
      direction: { reads: true, writes: false },
      detail: '1 sink (1 connector)',
    });
  });

  it('says when a connector has not reported its type, or there are none', () => {
    expect(connectDirection(['sink', undefined]).detail).toBe(
      '1 sink, 1 not reported yet (2 connectors)'
    );
    expect(connectDirection([])).toEqual({
      direction: { reads: false, writes: false },
      detail: 'No connectors',
    });
  });
});

describe('bridgeDirection', () => {
  it('writes with its producer and reads with its consumer', () => {
    expect(formatDirection(bridgeDirection(bridge('b', true, false)).direction)).toBe('Writes to');
    expect(formatDirection(bridgeDirection(bridge('b', false, true)).direction)).toBe('Reads from');
    expect(bridgeDirection(bridge('b', false, false))).toEqual({
      direction: { reads: false, writes: false },
      detail: 'Producer and consumer off',
    });
  });
});
