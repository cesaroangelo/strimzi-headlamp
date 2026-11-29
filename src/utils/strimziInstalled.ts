/**
 * Detects whether the Strimzi operator is installed on a cluster.
 *
 * Reads the API group list (/apis) once per cluster. Headlamp switches
 * clusters without reloading the page, so the result is cached per cluster
 * name and never shared between clusters.
 *
 * Resource classes do not need this: they declare every supported API
 * version and Headlamp picks the one the cluster serves. The result only
 * tells an empty list apart from a cluster without Strimzi.
 */
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';

export interface StrimziPresence {
  /** False while the check is still running. */
  ready: boolean;
  /** True if the kafka.strimzi.io API group exists on the cluster. */
  installed: boolean;
}

/** Shown before the check ends. Optimistic, so lists do not flash "not installed". */
const PENDING: StrimziPresence = { ready: false, installed: true };

const cache = new Map<string, StrimziPresence>();
/** One shared promise per cluster, so /apis is never requested twice at once. */
const pending = new Map<string, Promise<StrimziPresence>>();

async function check(cluster: string): Promise<StrimziPresence> {
  const data = await ApiProxy.clusterRequest('/apis', { cluster });
  const groups: Array<{ name: string }> = data?.groups ?? [];
  return { ready: true, installed: groups.some(g => g.name === 'kafka.strimzi.io') };
}

/**
 * Resolves whether Strimzi is installed on the given cluster.
 *
 * A failed request (network, auth) is not cached: the caller gets an
 * optimistic answer and the next call tries again.
 */
export function resolveStrimziPresence(cluster: string): Promise<StrimziPresence> {
  const cached = cache.get(cluster);
  if (cached) return Promise.resolve(cached);

  let promise = pending.get(cluster);
  if (!promise) {
    promise = check(cluster)
      .then(result => {
        cache.set(cluster, result);
        return result;
      })
      .catch((): StrimziPresence => ({ ready: true, installed: true }))
      .finally(() => {
        pending.delete(cluster);
      });
    pending.set(cluster, promise);
  }
  return promise;
}

/** Cached result for a cluster, or the pending value if not checked yet. */
export function getStrimziPresence(cluster: string): StrimziPresence {
  return cache.get(cluster) ?? PENDING;
}

/**
 * Combines the results of several clusters. Strimzi counts as installed if
 * any cluster has it, because lists show the resources of all of them.
 */
export function combinePresence(results: StrimziPresence[]): StrimziPresence {
  if (results.length === 0) return PENDING;
  return {
    ready: results.every(r => r.ready),
    installed: results.some(r => r.installed),
  };
}

/** Clears the cache. For tests. */
export function _resetStrimziPresenceCache(): void {
  cache.clear();
  pending.clear();
}
