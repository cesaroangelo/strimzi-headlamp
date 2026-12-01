import { formatStorage, indexNodePools, kafkaClusterKey, scalePatch } from './nodePools';

const pool = (cluster: string, namespace: string, name: string, kafka?: string) => ({
  cluster,
  jsonData: {
    metadata: {
      name,
      namespace,
      labels: kafka ? { 'strimzi.io/cluster': kafka } : undefined,
    },
  },
});

describe('indexNodePools', () => {
  it('groups pools by Kafka cluster', () => {
    const brokers = pool('east', 'prod', 'brokers', 'orders');
    const controllers = pool('east', 'prod', 'controllers', 'orders');
    const index = indexNodePools([brokers, controllers]);

    expect(index.get(kafkaClusterKey('east', 'prod', 'orders'))).toEqual([
      brokers.jsonData,
      controllers.jsonData,
    ]);
  });

  it('keeps apart Kafka clusters with the same name', () => {
    const index = indexNodePools([
      pool('east', 'prod', 'a', 'orders'),
      pool('east', 'dev', 'b', 'orders'),
      pool('west', 'prod', 'c', 'orders'),
    ]);

    expect(index.size).toBe(3);
    expect(index.get(kafkaClusterKey('west', 'prod', 'orders'))).toHaveLength(1);
  });

  it('skips pools without the cluster label', () => {
    expect(indexNodePools([pool('east', 'prod', 'stray')]).size).toBe(0);
  });

  it('returns an empty index for no pools', () => {
    expect(indexNodePools([]).size).toBe(0);
  });
});

describe('formatStorage', () => {
  it('shows the type and size of a single volume', () => {
    expect(formatStorage({ type: 'persistent-claim', size: '100Gi' })).toBe(
      'persistent-claim 100Gi'
    );
  });

  it('shows the type alone when there is no size', () => {
    expect(formatStorage({ type: 'ephemeral' })).toBe('ephemeral');
  });

  it('lists the volumes of a jbod storage', () => {
    expect(
      formatStorage({
        type: 'jbod',
        volumes: [
          { id: 0, type: 'persistent-claim', size: '100Gi' },
          { id: 1, type: 'persistent-claim', size: '500Gi' },
        ],
      })
    ).toBe('persistent-claim 100Gi, persistent-claim 500Gi');
  });

  it('handles a jbod storage without volumes and a missing storage', () => {
    expect(formatStorage({ type: 'jbod' })).toBe('jbod');
    expect(formatStorage(undefined)).toBe('-');
  });
});

describe('scalePatch', () => {
  it('sets only the replicas', () => {
    expect(scalePatch(5)).toEqual({ spec: { replicas: 5 } });
    expect(scalePatch(0)).toEqual({ spec: { replicas: 0 } });
  });
});
