import { describe, expect, it } from 'vitest';
import { kafkaClients } from './kafkaClients';

const kafka = { cluster: 'east', metadata: { name: 'main', namespace: 'prod' } };
const BOOTSTRAP = 'main-kafka-bootstrap.prod.svc:9092';
const OTHER = 'other-kafka-bootstrap.prod.svc:9092';

const client = (name: string, namespace = 'apps', cluster = 'east') => ({
  cluster,
  metadata: { name, namespace },
});
const connect = (name: string, bootstrapServers: string, cluster?: string) => ({
  ...client(name, 'apps', cluster),
  bootstrapServers,
});
const mirrorMaker = (name: string, target: string, sources: string[]) => ({
  ...client(name),
  target: { alias: 't', bootstrapServers: target },
  mirrors: sources.map(s => ({ source: { alias: 's', bootstrapServers: s }, connectors: [] })),
});

describe('kafkaClients', () => {
  it('finds each kind of client by its bootstrap servers, in any namespace', () => {
    const clients = kafkaClients(kafka, {
      connects: [connect('sink', BOOTSTRAP), connect('elsewhere', OTHER)],
      mirrorMakers: [
        mirrorMaker('from-main', OTHER, [BOOTSTRAP]),
        mirrorMaker('to-main', BOOTSTRAP, [OTHER]),
        mirrorMaker('within', BOOTSTRAP, [OTHER, BOOTSTRAP]),
        mirrorMaker('unrelated', OTHER, [OTHER]),
      ],
      bridges: [connect('http', BOOTSTRAP)],
    });

    expect(clients.map(c => [c.resource.metadata.name, c.kind, c.usesAs])).toEqual([
      ['sink', 'Connect', 'Kafka cluster'],
      ['from-main', 'MirrorMaker 2', 'source'],
      ['to-main', 'MirrorMaker 2', 'target'],
      ['within', 'MirrorMaker 2', 'source and target'],
      ['http', 'Bridge', 'Kafka cluster'],
    ]);
  });

  it('ignores clients on another Kubernetes cluster', () => {
    const clients = kafkaClients(kafka, {
      connects: [connect('sink', BOOTSTRAP, 'west')],
      mirrorMakers: [],
      bridges: [],
    });
    expect(clients).toEqual([]);
  });

  it('finds none while the lists load', () => {
    expect(kafkaClients(kafka, { connects: null, mirrorMakers: null, bridges: null })).toEqual([]);
  });
});
