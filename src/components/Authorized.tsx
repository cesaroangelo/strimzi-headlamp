import React from 'react';
import { AuthorizationCache, authorizationKey } from '../utils/authorization';
import {
  inNamespaces,
  kafkaNamespaces,
  type KafkaClusterRef,
  type NamespaceRef,
} from '../utils/clusters';

/** What a permission check needs from a resource: a KubeObject fits. */
export interface Checkable {
  cluster?: string;
  jsonData?: {
    apiVersion?: string;
    kind?: string;
    metadata?: { name?: string; namespace?: string };
  };
  getAuthorization(verb: string): Promise<{ status?: { allowed?: boolean } } | undefined>;
}

const cache = new AuthorizationCache();

function keyOf(item: Checkable, verb: string): string {
  const json = item.jsonData;
  return authorizationKey(
    {
      cluster: item.cluster,
      apiVersion: json?.apiVersion,
      kind: json?.kind,
      namespace: json?.metadata?.namespace,
      name: json?.metadata?.name,
    },
    verb
  );
}

/**
 * Whether the user may `verb` each item, on the item's own cluster. False
 * until the answer arrives and when the check fails. Memoise `items`: a new
 * array runs the checks again, from the cache.
 */
export function useAuthorizations(items: Checkable[], verb: string): boolean[] {
  const [answers, setAnswers] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    let active = true;
    for (const item of items) {
      const key = keyOf(item, verb);
      cache
        .get(key, async () => (await item.getAuthorization(verb))?.status?.allowed === true)
        .then(allowed => {
          if (!active) return;
          setAnswers(prev => (prev[key] === allowed ? prev : { ...prev, [key]: allowed }));
        });
    }
    return () => {
      active = false;
    };
  }, [items, verb]);

  return React.useMemo(
    () =>
      items.map(item => {
        const key = keyOf(item, verb);
        return answers[key] ?? cache.peek(key) ?? false;
      }),
    [items, verb, answers]
  );
}

/** Whether the user may `verb` the item. See `useAuthorizations`. */
export function useAuthorized(item: Checkable | null | undefined, verb: string): boolean {
  const items = React.useMemo(() => (item ? [item] : []), [item]);
  return useAuthorizations(items, verb)[0] ?? false;
}

/** A resource class: what checking `create` in a namespace needs. */
export interface CreatableClass {
  kind: string;
  apiVersion: string | string[];
  getAuthorization(
    verb: string,
    attrs?: { namespace?: string },
    cluster?: string
  ): Promise<{ status?: { allowed?: boolean } } | undefined>;
}

function createCheck(resourceClass: CreatableClass, ns: NamespaceRef): Checkable {
  return {
    cluster: ns.k8sCluster,
    jsonData: {
      apiVersion: String(resourceClass.apiVersion),
      kind: resourceClass.kind,
      metadata: { namespace: ns.namespace },
    },
    getAuthorization: verb =>
      resourceClass.getAuthorization(verb, { namespace: ns.namespace }, ns.k8sCluster || undefined),
  };
}

/**
 * Where the user may create a `resourceClass`: the Kafka clusters in whose
 * namespace they may, and whether to offer Create at all. Not while the
 * clusters are unknown (null, see `knownClusters`), nor when none of them
 * allows it. With no Kafka cluster at all, Create stays, so its form can say
 * what is missing.
 */
export function useCreatableTargets<T extends KafkaClusterRef>(
  resourceClass: CreatableClass,
  kafkaClusters: T[] | null
): { targets: T[]; canCreate: boolean } {
  const namespaces = React.useMemo(() => kafkaNamespaces(kafkaClusters ?? []), [kafkaClusters]);
  const checks = React.useMemo(
    () => namespaces.map(ns => createCheck(resourceClass, ns)),
    [resourceClass, namespaces]
  );
  const allowed = useAuthorizations(checks, 'create');

  return React.useMemo(() => {
    if (kafkaClusters === null) return { targets: [], canCreate: false };
    const targets = inNamespaces(
      kafkaClusters,
      namespaces.filter((_, i) => allowed[i])
    );
    return { targets, canCreate: kafkaClusters.length === 0 || targets.length > 0 };
  }, [kafkaClusters, namespaces, allowed]);
}

/**
 * Shows its children only if the user may `authVerb` the item. Use it in
 * place of Headlamp's AuthVisible: see `utils/authorization.ts` for why.
 */
export function Authorized({
  item,
  authVerb,
  children,
}: {
  item: Checkable | null | undefined;
  authVerb: string;
  children?: React.ReactNode;
}) {
  return useAuthorized(item, authVerb) ? <>{children}</> : null;
}
