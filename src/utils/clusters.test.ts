import {
  clusterNamesInNamespace,
  clusterNamespaces,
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
