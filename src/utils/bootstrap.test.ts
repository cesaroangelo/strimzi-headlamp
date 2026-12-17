import { describe, expect, it } from 'vitest';
import { findKafkaByBootstrap } from './bootstrap';

const kafka = (name: string, namespace = 'prod', cluster = 'east') => ({
  cluster,
  metadata: { name, namespace },
});
const client = { cluster: 'east', metadata: { name: 'client', namespace: 'prod' } };

describe('findKafkaByBootstrap', () => {
  const main = kafka('main');
  const other = kafka('main', 'kafka');
  const kafkas = [main, other, kafka('main', 'prod', 'west')];

  it.each([
    ['main-kafka-bootstrap:9092', main],
    ['main-kafka-bootstrap.prod.svc:9093', main],
    ['main-kafka-bootstrap.kafka.svc.cluster.local:9093', other],
    ['main-kafka-bootstrap.kafka:9092', other],
    ['MAIN-KAFKA-BOOTSTRAP:9092', main],
    // A listener of its own has a bootstrap Service of its own.
    ['main-kafka-external-bootstrap:9094', main],
    // The first server that names a Kafka cluster wins.
    ['kafka.example.com:9092, main-kafka-bootstrap:9092', main],
  ])('finds the cluster %s points to', (servers, expected) => {
    expect(findKafkaByBootstrap(servers, client, kafkas)).toBe(expected);
  });

  it.each([
    ['kafka.example.com:9092'],
    ['main-kafka-brokers:9092'],
    ['missing-kafka-bootstrap:9092'],
    ['main-kafka-bootstrap.staging.svc:9092'],
  ])('finds nothing for %s', servers => {
    expect(findKafkaByBootstrap(servers, client, kafkas)).toBeUndefined();
  });

  it('looks only on the Kubernetes cluster of the client', () => {
    const west = { ...client, cluster: 'west' };
    expect(findKafkaByBootstrap('main-kafka-bootstrap:9092', west, kafkas)).toBe(kafkas[2]);
  });

  it('prefers the shared Service when a cluster name contains "-kafka-"', () => {
    const outer = kafka('a');
    const inner = kafka('a-kafka-b');
    expect(findKafkaByBootstrap('a-kafka-b-kafka-bootstrap:9092', client, [outer, inner])).toBe(
      inner
    );
  });

  it('takes the longest cluster name for a listener Service', () => {
    const outer = kafka('a');
    const inner = kafka('a-kafka-b');
    const server = 'a-kafka-b-kafka-external-bootstrap:9094';
    expect(findKafkaByBootstrap(server, client, [outer, inner])).toBe(inner);
    expect(findKafkaByBootstrap(server, client, [inner, outer])).toBe(inner);
    expect(findKafkaByBootstrap('a-kafka-external-bootstrap:9094', client, [inner, outer])).toBe(
      outer
    );
  });

  it('finds nothing without servers or while the clusters load', () => {
    expect(findKafkaByBootstrap(undefined, client, kafkas)).toBeUndefined();
    expect(findKafkaByBootstrap('main-kafka-bootstrap:9092', client, null)).toBeUndefined();
  });
});
