import type { KafkaOperatorsLike } from './resourceHelpers';

/**
 * A Kafka cluster as the create forms need it. `cluster` is the Kubernetes
 * cluster (Headlamp's name for it) the Kafka cluster runs on. Kafka resource
 * objects match this shape.
 */
export type KafkaClusterRef = {
  cluster?: string;
  metadata: { namespace?: string; name: string };
  /** The resource, for the warnings about what the cluster runs. */
  jsonData?: KafkaOperatorsLike;
};

// useList returns null while the query is loading, so every function here
// accepts a null list.

function onCluster(clusters: KafkaClusterRef[] | null, k8sCluster?: string): KafkaClusterRef[] {
  const all = clusters ?? [];
  return k8sCluster === undefined ? all : all.filter(c => (c.cluster ?? '') === k8sCluster);
}

/** Unique, sorted Kubernetes clusters that run at least one Kafka cluster. */
export function kubernetesClusters(clusters: KafkaClusterRef[] | null): string[] {
  return [...new Set((clusters ?? []).map(c => c.cluster ?? ''))].sort();
}

/**
 * Unique, sorted namespaces that contain at least one Kafka cluster. Pass
 * `k8sCluster` to look at one Kubernetes cluster only.
 */
export function clusterNamespaces(
  clusters: KafkaClusterRef[] | null,
  k8sCluster?: string
): string[] {
  const namespaces = onCluster(clusters, k8sCluster)
    .map(cluster => cluster.metadata.namespace)
    .filter((namespace): namespace is string => Boolean(namespace));
  return [...new Set(namespaces)].sort();
}

/**
 * Sorted names of the Kafka clusters in the given namespace. Pass
 * `k8sCluster` to look at one Kubernetes cluster only.
 */
export function clusterNamesInNamespace(
  clusters: KafkaClusterRef[] | null,
  namespace: string,
  k8sCluster?: string
): string[] {
  if (!namespace) return [];
  return onCluster(clusters, k8sCluster)
    .filter(cluster => cluster.metadata.namespace === namespace)
    .map(cluster => cluster.metadata.name)
    .sort();
}

/** Where a new topic or user goes. */
export interface KafkaTarget {
  k8sCluster: string;
  namespace: string;
  cluster: string;
}

/**
 * First valid target, used to fill a create form. With `prefer`, keeps each
 * part that is still valid and picks the first option for the rest, so
 * changing the Kubernetes cluster or the namespace resets what depends on it.
 */
export function pickKafkaTarget(
  clusters: KafkaClusterRef[] | null,
  prefer: Partial<KafkaTarget> = {}
): KafkaTarget {
  const pick = (options: string[], wanted?: string) =>
    wanted !== undefined && options.includes(wanted) ? wanted : (options[0] ?? '');

  const k8sCluster = pick(kubernetesClusters(clusters), prefer.k8sCluster);
  const namespace = pick(clusterNamespaces(clusters, k8sCluster), prefer.namespace);
  const cluster = pick(clusterNamesInNamespace(clusters, namespace, k8sCluster), prefer.cluster);
  return { k8sCluster, namespace, cluster };
}

/** The Kafka cluster a form targets, if it is in the list. */
export function findKafkaCluster<T extends KafkaClusterRef>(
  clusters: T[] | null,
  target: KafkaTarget
): T | undefined {
  return (clusters ?? []).find(
    c =>
      (c.cluster ?? '') === target.k8sCluster &&
      c.metadata.namespace === target.namespace &&
      c.metadata.name === target.cluster
  );
}

/** A resource as the map sees it: its labels, and the cluster it was read from. */
export interface LabelledResource {
  cluster?: string;
  metadata: { name: string; namespace?: string; labels?: Record<string, string> };
}

/**
 * The resource a Strimzi resource belongs to, named by its
 * `strimzi.io/cluster` label: the Kafka cluster of a topic, user or node
 * pool, the Connect cluster of a connector. The owner is on the same
 * Kubernetes cluster and in the same namespace; with several Kubernetes
 * clusters in view, the same name can exist on each.
 */
export function findOwner<T extends LabelledResource>(
  child: LabelledResource,
  owners: T[] | null
): T | undefined {
  const name = child.metadata.labels?.['strimzi.io/cluster'];
  if (!name || !owners) return undefined;
  return owners.find(
    owner =>
      owner.metadata.name === name &&
      owner.metadata.namespace === child.metadata.namespace &&
      (owner.cluster ?? '') === (child.cluster ?? '')
  );
}

/** A namespace on a Kubernetes cluster. */
export interface NamespaceRef {
  k8sCluster: string;
  namespace: string;
}

function namespaceOf(cluster: KafkaClusterRef): NamespaceRef {
  return { k8sCluster: cluster.cluster ?? '', namespace: cluster.metadata.namespace ?? '' };
}

function sameNamespace(a: NamespaceRef, b: NamespaceRef): boolean {
  return a.k8sCluster === b.k8sCluster && a.namespace === b.namespace;
}

/**
 * The Kafka clusters of a list, or null when they are not known: while the
 * list loads, and when it failed. Headlamp gives an empty list for a failed
 * one, which would read as "no Kafka cluster". A 404 only means that a
 * Kubernetes cluster has no Strimzi, so its empty list stands.
 */
export function knownClusters<T extends KafkaClusterRef>(
  items: T[] | null,
  error: { status?: number } | null | undefined
): T[] | null {
  const failed = Boolean(error) && error?.status !== 404;
  return items?.length === 0 && failed ? null : items;
}

/** The namespaces that hold the given Kafka clusters, each once. */
export function kafkaNamespaces(clusters: KafkaClusterRef[]): NamespaceRef[] {
  const found: NamespaceRef[] = [];
  for (const cluster of clusters) {
    const ref = namespaceOf(cluster);
    if (!found.some(seen => sameNamespace(seen, ref))) found.push(ref);
  }
  return found;
}

/** The Kafka clusters in one of the given namespaces. */
export function inNamespaces<T extends KafkaClusterRef>(
  clusters: T[],
  namespaces: NamespaceRef[]
): T[] {
  return clusters.filter(cluster => namespaces.some(ns => sameNamespace(ns, namespaceOf(cluster))));
}
