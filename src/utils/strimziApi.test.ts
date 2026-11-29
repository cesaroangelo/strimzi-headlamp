import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { createResource, type NewResource } from './strimziApi';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { clusterRequest: vi.fn() },
}));

const clusterRequest = ApiProxy.clusterRequest as ReturnType<typeof vi.fn>;

const topicClass = {
  apiVersion: ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'],
  apiName: 'kafkatopics',
};

const topic: NewResource = {
  kind: 'KafkaTopic',
  metadata: { name: 'orders', namespace: 'prod' },
  spec: { partitions: 3 },
};

const notFound = Object.assign(new Error('Not Found'), { status: 404 });

beforeEach(() => vi.clearAllMocks());

describe('createResource', () => {
  it('posts to the newest API version on the given cluster', async () => {
    clusterRequest.mockResolvedValue({});

    await createResource(topicClass, topic, 'west');

    expect(clusterRequest).toHaveBeenCalledTimes(1);
    const [path, params] = clusterRequest.mock.calls[0];
    expect(path).toBe('/apis/kafka.strimzi.io/v1/namespaces/prod/kafkatopics');
    expect(params.cluster).toBe('west');
    expect(params.method).toBe('POST');
    expect(JSON.parse(params.body)).toEqual({ apiVersion: 'kafka.strimzi.io/v1', ...topic });
  });

  it('falls back to the older version, with a matching body, when the newest is not served', async () => {
    clusterRequest.mockRejectedValueOnce(notFound).mockResolvedValueOnce({});

    await createResource(topicClass, topic, 'west');

    expect(clusterRequest).toHaveBeenCalledTimes(2);
    const [path, params] = clusterRequest.mock.calls[1];
    expect(path).toBe('/apis/kafka.strimzi.io/v1beta2/namespaces/prod/kafkatopics');
    expect(params.cluster).toBe('west');
    expect(JSON.parse(params.body).apiVersion).toBe('kafka.strimzi.io/v1beta2');
  });

  it('does not retry on errors other than 404', async () => {
    const conflict = Object.assign(new Error('already exists'), { status: 409 });
    clusterRequest.mockRejectedValue(conflict);

    await expect(createResource(topicClass, topic, 'west')).rejects.toBe(conflict);
    expect(clusterRequest).toHaveBeenCalledTimes(1);
  });

  it('reports the 404 when no version is served', async () => {
    clusterRequest.mockRejectedValue(notFound);

    await expect(createResource(topicClass, topic, 'west')).rejects.toBe(notFound);
    expect(clusterRequest).toHaveBeenCalledTimes(2);
  });

  it('accepts a class with a single API version', async () => {
    clusterRequest.mockResolvedValue({});

    await createResource({ apiVersion: 'kafka.strimzi.io/v1', apiName: 'kafkausers' }, topic, '');

    expect(clusterRequest.mock.calls[0][0]).toBe(
      '/apis/kafka.strimzi.io/v1/namespaces/prod/kafkausers'
    );
  });
});
