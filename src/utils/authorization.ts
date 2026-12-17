/**
 * Cache of permission checks, one answer per resource and verb.
 *
 * Headlamp's AuthVisible (0.46 and earlier) keys its answer on the name,
 * kind and verb but not on the namespace, so two resources with the same name
 * in different namespaces share one answer. This cache keys on the cluster
 * and namespace too.
 */

export interface AuthTarget {
  cluster?: string;
  apiVersion?: string;
  kind?: string;
  namespace?: string;
  name?: string;
}

export function authorizationKey(target: AuthTarget, verb: string): string {
  const { cluster = '', apiVersion = '', kind = '', namespace = '', name = '' } = target;
  return JSON.stringify([cluster, apiVersion, kind, namespace, name, verb]);
}

/** How long an answer is kept: as long as Headlamp keeps its own. */
export const AUTHORIZATION_TTL_MS = 3 * 60_000;

/** Above this many entries, expired ones are dropped. */
const PRUNE_ABOVE = 500;

interface Entry {
  at: number;
  allowed?: boolean;
  pending: Promise<boolean>;
}

export class AuthorizationCache {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly ttlMs = AUTHORIZATION_TTL_MS,
    private readonly now: () => number = Date.now
  ) {}

  /** The answer for `key`, if one is known and fresh. */
  peek(key: string): boolean | undefined {
    return this.fresh(key)?.allowed;
  }

  /**
   * The answer for `key`. `check` runs only when there is no fresh answer and
   * no request in flight. A failed check reads as not allowed and is not kept,
   * so the next caller asks again.
   */
  get(key: string, check: () => Promise<boolean>): Promise<boolean> {
    const cached = this.fresh(key);
    if (cached) return cached.pending;

    if (this.entries.size > PRUNE_ABOVE) this.prune();
    const entry: Entry = { at: this.now(), pending: Promise.resolve(false) };
    // Through a promise, so a check that throws at once counts as failed too.
    entry.pending = Promise.resolve()
      .then(check)
      .then(
        allowed => {
          entry.allowed = allowed;
          return allowed;
        },
        () => {
          if (this.entries.get(key) === entry) this.entries.delete(key);
          return false;
        }
      );
    this.entries.set(key, entry);
    return entry.pending;
  }

  private fresh(key: string): Entry | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (this.now() - entry.at < this.ttlMs) return entry;
    this.entries.delete(key);
    return undefined;
  }

  private prune() {
    for (const key of [...this.entries.keys()]) this.fresh(key);
  }
}
