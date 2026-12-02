import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';

/** What `createResource` needs from a resource class. */
export interface CreatableResourceClass {
  apiVersion: string | string[];
  apiName: string;
}

export interface NewResource {
  kind: string;
  metadata: {
    name: string;
    namespace: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec?: unknown;
}

/**
 * Creates a namespaced resource on the given cluster.
 *
 * The class lists every API version the plugin supports, newest first. A
 * cluster serves only some of them, and the `apiVersion` in the body must
 * match the one in the URL, so each version is tried with a matching body
 * until the cluster accepts one. A 404 means that version is not served.
 *
 * The cluster is always explicit: with several clusters selected, Headlamp's
 * default is the first one, which may not be the one the user picked.
 */
export async function createResource(
  resourceClass: CreatableResourceClass,
  resource: NewResource,
  cluster: string
): Promise<unknown> {
  const versions = ([] as string[]).concat(resourceClass.apiVersion);
  const { namespace } = resource.metadata;

  for (let i = 0; i < versions.length; i++) {
    const apiVersion = versions[i];
    try {
      return await ApiProxy.clusterRequest(
        `/apis/${apiVersion}/namespaces/${namespace}/${resourceClass.apiName}`,
        {
          cluster,
          method: 'POST',
          body: JSON.stringify({ apiVersion, ...resource }),
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } catch (err) {
      const notServed = (err as { status?: number })?.status === 404;
      if (notServed && i < versions.length - 1) continue;
      throw err;
    }
  }
  throw new Error(`${resourceClass.apiName}: no API version to try`);
}
