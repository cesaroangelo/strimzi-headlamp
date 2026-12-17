import React from 'react';
import { AuthorizationCache, authorizationKey } from '../utils/authorization';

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
 * Whether the user may `verb` the item, on the item's own cluster. False
 * until the answer arrives and when the check fails.
 */
export function useAuthorized(item: Checkable | null | undefined, verb: string): boolean {
  const key = item ? keyOf(item, verb) : '';
  const [answer, setAnswer] = React.useState<{ key: string; allowed: boolean } | null>(null);

  React.useEffect(() => {
    if (!item) return;
    let active = true;
    cache
      .get(key, async () => (await item.getAuthorization(verb))?.status?.allowed === true)
      .then(allowed => {
        if (!active) return;
        setAnswer(prev =>
          prev?.key === key && prev.allowed === allowed ? prev : { key, allowed }
        );
      });
    return () => {
      active = false;
    };
  }, [item, key, verb]);

  if (!item) return false;
  if (answer?.key === key) return answer.allowed;
  return cache.peek(key) ?? false;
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
