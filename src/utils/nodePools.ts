/** Storage of a node pool: one volume, or several under `jbod`. */
export interface PoolStorage {
  type: string;
  size?: string;
  volumes?: Array<{ id?: number; type: string; size?: string }>;
}

/** Short text for a node pool's storage, such as `persistent-claim 100Gi`. */
export function formatStorage(storage: PoolStorage | undefined): string {
  if (!storage) return '-';
  if (storage.type === 'jbod') {
    const volumes = (storage.volumes ?? []).map(volume => formatStorage(volume));
    return volumes.length > 0 ? volumes.join(', ') : 'jbod';
  }
  return [storage.type, storage.size].filter(Boolean).join(' ');
}

/** Merge patch that sets the number of nodes in a pool. */
export function scalePatch(replicas: number) {
  return { spec: { replicas } };
}

/** A node pool as the index needs it. KafkaNodePool objects match this shape. */
export interface IndexablePool<T> {
  /** Kubernetes cluster the pool lives on. */
  cluster: string;
  jsonData: T & {
    metadata: { namespace?: string; labels?: Record<string, string> };
  };
}

/** Key of a Kafka cluster: Kubernetes cluster, namespace and name. */
export function kafkaClusterKey(
  k8sCluster: string,
  namespace: string | undefined,
  name: string
): string {
  return `${k8sCluster}/${namespace ?? ''}/${name}`;
}

/**
 * Groups node pools by the Kafka cluster they belong to. The same Kafka
 * cluster name can exist in several namespaces and Kubernetes clusters, so
 * the key holds all three.
 */
export function indexNodePools<T>(pools: IndexablePool<T>[]): Map<string, T[]> {
  const index = new Map<string, T[]>();
  for (const pool of pools) {
    const { metadata } = pool.jsonData;
    const kafkaName = metadata.labels?.['strimzi.io/cluster'];
    if (!kafkaName) continue;
    const key = kafkaClusterKey(pool.cluster, metadata.namespace, kafkaName);
    index.set(key, [...(index.get(key) ?? []), pool.jsonData]);
  }
  return index;
}
