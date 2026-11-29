import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import {
  _resetStrimziPresenceCache,
  combinePresence,
  getStrimziPresence,
  resolveStrimziPresence,
} from './strimziInstalled';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { clusterRequest: vi.fn() },
}));

const clusterRequest = ApiProxy.clusterRequest as ReturnType<typeof vi.fn>;

const groups = (...names: string[]) => ({ groups: names.map(name => ({ name })) });

beforeEach(() => {
  _resetStrimziPresenceCache();
  vi.clearAllMocks();
});

describe('resolveStrimziPresence', () => {
  it('reports Strimzi as installed when the API group exists', async () => {
    clusterRequest.mockResolvedValue(groups('apps', 'kafka.strimzi.io'));
    await expect(resolveStrimziPresence('east')).resolves.toEqual({ ready: true, installed: true });
  });

  it('reports Strimzi as missing when the API group is absent', async () => {
    clusterRequest.mockResolvedValue(groups('apps', 'batch'));
    await expect(resolveStrimziPresence('east')).resolves.toEqual({
      ready: true,
      installed: false,
    });
  });

  it('asks the cluster it was given', async () => {
    clusterRequest.mockResolvedValue(groups('kafka.strimzi.io'));
    await resolveStrimziPresence('west');
    expect(clusterRequest).toHaveBeenCalledWith('/apis', { cluster: 'west' });
  });

  it('keeps a separate answer for each cluster', async () => {
    clusterRequest.mockImplementation(async (_path: string, { cluster }: { cluster: string }) =>
      cluster === 'east' ? groups('kafka.strimzi.io') : groups('apps')
    );

    const east = await resolveStrimziPresence('east');
    const west = await resolveStrimziPresence('west');

    expect(east.installed).toBe(true);
    expect(west.installed).toBe(false);
    expect(getStrimziPresence('east').installed).toBe(true);
    expect(getStrimziPresence('west').installed).toBe(false);
  });

  it('asks each cluster only once', async () => {
    clusterRequest.mockResolvedValue(groups('kafka.strimzi.io'));

    await Promise.all([
      resolveStrimziPresence('east'),
      resolveStrimziPresence('east'),
      resolveStrimziPresence('east'),
    ]);
    await resolveStrimziPresence('east');

    expect(clusterRequest).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed request and tries again', async () => {
    clusterRequest.mockRejectedValueOnce(new Error('network error'));

    const first = await resolveStrimziPresence('east');
    expect(first).toEqual({ ready: true, installed: true });
    expect(getStrimziPresence('east').ready).toBe(false);

    clusterRequest.mockResolvedValue(groups('apps'));
    const second = await resolveStrimziPresence('east');
    expect(second.installed).toBe(false);
    expect(clusterRequest).toHaveBeenCalledTimes(2);
  });
});

describe('getStrimziPresence', () => {
  it('is optimistic before the check ends', () => {
    expect(getStrimziPresence('never-checked')).toEqual({ ready: false, installed: true });
  });
});

describe('combinePresence', () => {
  const yes = { ready: true, installed: true };
  const no = { ready: true, installed: false };
  const waiting = { ready: false, installed: true };

  it('is installed when any cluster has Strimzi', () => {
    expect(combinePresence([no, yes])).toEqual({ ready: true, installed: true });
  });

  it('is missing only when no cluster has Strimzi', () => {
    expect(combinePresence([no, no])).toEqual({ ready: true, installed: false });
  });

  it('is not ready until every cluster has answered', () => {
    expect(combinePresence([no, waiting]).ready).toBe(false);
  });

  it('is optimistic with no cluster in view', () => {
    expect(combinePresence([])).toEqual({ ready: false, installed: true });
  });
});
