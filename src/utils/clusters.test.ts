import {
  clusterNamesInNamespace,
  clusterNamespaces,
  findKafkaCluster,
  findOwner,
  inNamespaces,
  kafkaNamespaces,
  knownClusters,
  kubernetesClusters,
  pickKafkaTarget,
  type KafkaClusterRef,
} from './clusters';

const clusters: KafkaClusterRef[] = [
  { cluster: 'east', metadata: { namespace: 'prod', name: 'orders' } },
  { cluster: 'east', metadata: { namespace: 'prod', name: 'billing' } },
  { cluster: 'east', metadata: { namespace: 'dev', name: 'sandbox' } },
  { cluster: 'west', metadata: { namespace: 'prod', name: 'orders' } },
  { cluster: 'west', metadata: { namespace: 'staging', name: 'trial' } },
];

describe('kubernetesClusters', () => {
  it('returns unique Kubernetes clusters sorted alphabetically', () => {
    expect(kubernetesClusters(clusters)).toEqual(['east', 'west']);
  });

  it('returns an empty array while the list is loading', () => {
    expect(kubernetesClusters(null)).toEqual([]);
  });

  it('uses an empty name for objects without a Kubernetes cluster', () => {
    expect(kubernetesClusters([{ metadata: { name: 'a' } }])).toEqual(['']);
  });
});

describe('clusterNamespaces', () => {
  it('returns unique namespaces sorted alphabetically', () => {
    expect(clusterNamespaces(clusters)).toEqual(['dev', 'prod', 'staging']);
  });

  it('keeps only the namespaces of the given Kubernetes cluster', () => {
    expect(clusterNamespaces(clusters, 'west')).toEqual(['prod', 'staging']);
  });

  it('returns an empty array when the list is still loading (null)', () => {
    expect(clusterNamespaces(null)).toEqual([]);
  });

  it('ignores clusters without a namespace', () => {
    expect(clusterNamespaces([{ metadata: { name: 'orphan' } }])).toEqual([]);
  });
});

describe('clusterNamesInNamespace', () => {
  it('returns sorted cluster names within the namespace', () => {
    expect(clusterNamesInNamespace(clusters, 'prod', 'east')).toEqual(['billing', 'orders']);
  });

  it('does not mix Kafka clusters of different Kubernetes clusters', () => {
    expect(clusterNamesInNamespace(clusters, 'prod', 'west')).toEqual(['orders']);
  });

  it('returns an empty array when the list is still loading (null)', () => {
    expect(clusterNamesInNamespace(null, 'prod')).toEqual([]);
  });

  it('returns an empty array without a namespace', () => {
    expect(clusterNamesInNamespace(clusters, '')).toEqual([]);
  });
});

describe('pickKafkaTarget', () => {
  it('picks the first option at every level', () => {
    expect(pickKafkaTarget(clusters)).toEqual({
      k8sCluster: 'east',
      namespace: 'dev',
      cluster: 'sandbox',
    });
  });

  it('keeps a preferred target that exists', () => {
    const target = { k8sCluster: 'west', namespace: 'prod', cluster: 'orders' };
    expect(pickKafkaTarget(clusters, target)).toEqual(target);
  });

  it('resets namespace and Kafka cluster when the Kubernetes cluster changes', () => {
    const previous = { k8sCluster: 'west', namespace: 'dev', cluster: 'sandbox' };
    expect(pickKafkaTarget(clusters, previous)).toEqual({
      k8sCluster: 'west',
      namespace: 'prod',
      cluster: 'orders',
    });
  });

  it('resets the Kafka cluster when the namespace changes', () => {
    const previous = { k8sCluster: 'east', namespace: 'prod', cluster: 'sandbox' };
    expect(pickKafkaTarget(clusters, previous)).toEqual({
      k8sCluster: 'east',
      namespace: 'prod',
      cluster: 'billing',
    });
  });

  it('returns empty values when there is no Kafka cluster', () => {
    expect(pickKafkaTarget([])).toEqual({ k8sCluster: '', namespace: '', cluster: '' });
    expect(pickKafkaTarget(null)).toEqual({ k8sCluster: '', namespace: '', cluster: '' });
  });
});

describe('findOwner', () => {
  const kafka = (cluster: string, namespace: string, name: string) => ({
    cluster,
    metadata: { name, namespace },
  });
  const topic = (cluster: string, namespace: string, owner?: string) => ({
    cluster,
    metadata: {
      name: 'orders',
      namespace,
      labels: owner ? { 'strimzi.io/cluster': owner } : undefined,
    },
  });
  const kafkas = [
    kafka('east', 'prod', 'main'),
    kafka('west', 'prod', 'main'),
    kafka('west', 'dev', 'main'),
  ];

  it('finds the Kafka cluster on the same Kubernetes cluster, not one of the same name elsewhere', () => {
    expect(findOwner(topic('west', 'prod', 'main'), kafkas)).toBe(kafkas[1]);
    expect(findOwner(topic('east', 'prod', 'main'), kafkas)).toBe(kafkas[0]);
  });

  it('looks only in the namespace of the resource', () => {
    expect(findOwner(topic('west', 'dev', 'main'), kafkas)).toBe(kafkas[2]);
    expect(findOwner(topic('east', 'dev', 'main'), kafkas)).toBeUndefined();
  });

  it('finds nothing without the label, or while the owners load', () => {
    expect(findOwner(topic('west', 'prod'), kafkas)).toBeUndefined();
    expect(findOwner(topic('west', 'prod', 'main'), null)).toBeUndefined();
  });

  it('matches resources that carry no cluster, as with a single cluster', () => {
    const single = [{ metadata: { name: 'main', namespace: 'prod' } }];
    const child = {
      metadata: { name: 'orders', namespace: 'prod', labels: { 'strimzi.io/cluster': 'main' } },
    };
    expect(findOwner(child, single)).toBe(single[0]);
  });
});

describe('findKafkaCluster', () => {
  it('finds the Kafka cluster on the Kubernetes cluster and in the namespace of the target', () => {
    const found = findKafkaCluster(clusters, {
      k8sCluster: 'west',
      namespace: 'prod',
      cluster: 'orders',
    });
    expect(found).toBe(clusters[3]);
  });

  it('finds nothing for a target that is not in the list', () => {
    expect(
      findKafkaCluster(clusters, { k8sCluster: 'west', namespace: 'dev', cluster: 'sandbox' })
    ).toBeUndefined();
    expect(findKafkaCluster(null, { k8sCluster: '', namespace: '', cluster: '' })).toBeUndefined();
  });
});

describe('knownClusters', () => {
  it('tells a list that failed from one with no Kafka cluster', () => {
    expect(knownClusters([], null)).toEqual([]);
    expect(knownClusters([], { status: 403 })).toBeNull();
    expect(knownClusters([], new Error('timeout') as { status?: number })).toBeNull();
    expect(knownClusters(null, null)).toBeNull();
  });

  it('keeps an empty list when Strimzi is not installed', () => {
    expect(knownClusters([], { status: 404 })).toEqual([]);
  });

  it('keeps what was read when only one Kubernetes cluster failed', () => {
    expect(knownClusters(clusters, { status: 403 })).toBe(clusters);
  });
});

describe('kafkaNamespaces', () => {
  it('lists each namespace once per Kubernetes cluster', () => {
    expect(kafkaNamespaces(clusters)).toEqual([
      { k8sCluster: 'east', namespace: 'prod' },
      { k8sCluster: 'east', namespace: 'dev' },
      { k8sCluster: 'west', namespace: 'prod' },
      { k8sCluster: 'west', namespace: 'staging' },
    ]);
    expect(kafkaNamespaces([])).toEqual([]);
  });
});

describe('inNamespaces', () => {
  it('keeps the clusters in the given namespaces, on the right Kubernetes cluster', () => {
    const names = inNamespaces(clusters, [{ k8sCluster: 'east', namespace: 'prod' }]).map(
      c => `${c.cluster}/${c.metadata.name}`
    );
    expect(names).toEqual(['east/orders', 'east/billing']);
    expect(inNamespaces(clusters, [])).toEqual([]);
  });
});
