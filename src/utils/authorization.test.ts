import { describe, expect, it, vi } from 'vitest';
import { AuthorizationCache, authorizationKey } from './authorization';

const topic = {
  cluster: 'east',
  apiVersion: 'kafka.strimzi.io/v1',
  kind: 'KafkaTopic',
  name: 'orders',
};

describe('authorizationKey', () => {
  it('differs by namespace, cluster and verb', () => {
    const keys = [
      authorizationKey({ ...topic, namespace: 'team-a' }, 'patch'),
      authorizationKey({ ...topic, namespace: 'team-b' }, 'patch'),
      authorizationKey({ ...topic, namespace: 'team-a', cluster: 'west' }, 'patch'),
      authorizationKey({ ...topic, namespace: 'team-a' }, 'delete'),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('AuthorizationCache', () => {
  it('asks once for concurrent and later callers', async () => {
    const cache = new AuthorizationCache();
    const check = vi.fn().mockResolvedValue(true);
    const answers = await Promise.all([cache.get('k', check), cache.get('k', check)]);
    expect(answers).toEqual([true, true]);
    expect(await cache.get('k', check)).toBe(true);
    expect(check).toHaveBeenCalledTimes(1);
    expect(cache.peek('k')).toBe(true);
  });

  it('asks again once the answer is older than the TTL', async () => {
    let now = 0;
    const cache = new AuthorizationCache(1000, () => now);
    const check = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await cache.get('k', check)).toBe(true);
    now = 999;
    expect(cache.peek('k')).toBe(true);
    now = 1000;
    expect(cache.peek('k')).toBeUndefined();
    expect(await cache.get('k', check)).toBe(false);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('reads a failed check as not allowed and does not keep it', async () => {
    const cache = new AuthorizationCache();
    const check = vi
      .fn()
      .mockRejectedValueOnce(new Error('forbidden'))
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValueOnce(true);
    expect(await cache.get('k', check)).toBe(false);
    expect(cache.peek('k')).toBeUndefined();
    expect(await cache.get('k', check)).toBe(false);
    expect(await cache.get('k', check)).toBe(true);
  });

  it('knows nothing before the first answer', () => {
    const cache = new AuthorizationCache();
    void cache.get('k', () => new Promise(() => {}));
    expect(cache.peek('k')).toBeUndefined();
    expect(cache.peek('other')).toBeUndefined();
  });
});
