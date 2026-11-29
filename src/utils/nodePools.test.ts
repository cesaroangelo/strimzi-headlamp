import { indexNodePools, kafkaClusterKey } from './nodePools';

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
