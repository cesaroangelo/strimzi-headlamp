import {
  buildTopicPatch,
  buildTopicResource,
  emptyTopicForm,
  topicToForm,
  validateTopicForm,
  type TopicLike,
} from './topicForm';

const target = { k8sCluster: 'east', namespace: 'prod', cluster: 'orders-kafka' };

const topic = (spec?: TopicLike['spec']): TopicLike => ({
  metadata: {
    name: 'orders',
    namespace: 'prod',
    labels: { 'strimzi.io/cluster': 'orders-kafka' },
  },
  spec,
});

describe('topicToForm', () => {
  it('reads the values the topic sets', () => {
    const form = topicToForm(
      topic({
        partitions: 6,
        replicas: 3,
        config: { 'retention.ms': 3600000, 'compression.type': 'zstd', 'min.insync.replicas': '2' },
      }),
      'east'
    );
    expect(form).toEqual({
      name: 'orders',
      ...target,
      partitions: '6',
      replicas: '3',
      retentionMs: '3600000',
      compressionType: 'zstd',
      minInSyncReplicas: '2',
    });
  });

  it('leaves unset fields empty instead of inventing defaults', () => {
    const form = topicToForm(topic());
    expect(form.partitions).toBe('');
    expect(form.replicas).toBe('');
    expect(form.retentionMs).toBe('');
    expect(form.compressionType).toBe('');
  });

  it('leaves the Kafka cluster empty when the label is missing', () => {
    expect(topicToForm({ metadata: { name: 'orphan' } }).cluster).toBe('');
  });
});

describe('validateTopicForm, creating', () => {
  const valid = emptyTopicForm({ ...target, name: 'orders' });

  it('accepts a name and a target, with everything else empty', () => {
    expect(validateTopicForm(valid)).toEqual({});
  });

  it('requires name, namespace and Kafka cluster', () => {
    expect(validateTopicForm(emptyTopicForm())).toEqual({
      name: 'Required',
      namespace: 'Required',
      cluster: 'Required',
    });
  });

  it('rejects a name Kubernetes would refuse', () => {
    expect(validateTopicForm({ ...valid, name: 'My_Topic' }).name).toMatch(/lowercase/);
  });

  it('rejects zero or negative partitions and replicas', () => {
    const errors = validateTopicForm({ ...valid, partitions: '0', replicas: '-1' });
    expect(errors.partitions).toBe('Must be at least 1');
    expect(errors.replicas).toBe('Must be at least 1');
  });

  it('allows -1 retention, which keeps messages forever', () => {
    expect(validateTopicForm({ ...valid, retentionMs: '-1' })).toEqual({});
    expect(validateTopicForm({ ...valid, retentionMs: '-2' }).retentionMs).toBeDefined();
  });

  it('keeps min in-sync replicas within the replicas', () => {
    expect(validateTopicForm({ ...valid, replicas: '3', minInSyncReplicas: '3' })).toEqual({});
    expect(
      validateTopicForm({ ...valid, replicas: '3', minInSyncReplicas: '4' }).minInSyncReplicas
    ).toBe('Must be at most 3');
  });
});

describe('validateTopicForm, editing', () => {
  const original = topic({ partitions: 6, replicas: 3 });
  const form = topicToForm(original);

  it('accepts the unchanged topic', () => {
    expect(validateTopicForm(form, original)).toEqual({});
  });

  it('does not let partitions go down', () => {
    expect(validateTopicForm({ ...form, partitions: '5' }, original).partitions).toMatch(
      /cannot remove partitions/
    );
    expect(validateTopicForm({ ...form, partitions: '12' }, original)).toEqual({});
  });

  it('does not let a set value be cleared', () => {
    const errors = validateTopicForm({ ...form, partitions: '', replicas: '' }, original);
    expect(errors.partitions).toBe('Required');
    expect(errors.replicas).toBe('Required');
  });

  it('accepts a topic that leaves partitions and replicas to the broker', () => {
    const bare = topic();
    expect(validateTopicForm(topicToForm(bare), bare)).toEqual({});
  });

  it('does not block a topic without the cluster label', () => {
    const orphan: TopicLike = { metadata: { name: 'orphan', namespace: 'prod' } };
    expect(validateTopicForm(topicToForm(orphan), orphan)).toEqual({});
  });
});

describe('buildTopicResource', () => {
  it('builds the topic with its cluster label', () => {
    const resource = buildTopicResource(
      emptyTopicForm({ ...target, name: 'orders', partitions: '6', replicas: '3' })
    );
    expect(resource).toEqual({
      kind: 'KafkaTopic',
      metadata: {
        name: 'orders',
        namespace: 'prod',
        labels: { 'strimzi.io/cluster': 'orders-kafka' },
      },
      spec: { partitions: 6, replicas: 3 },
    });
  });

  it('leaves out empty fields, so the broker defaults apply', () => {
    expect(buildTopicResource(emptyTopicForm({ ...target, name: 'orders' })).spec).toEqual({});
  });

  it('writes config values with their natural type', () => {
    const resource = buildTopicResource(
      emptyTopicForm({
        ...target,
        name: 'orders',
        retentionMs: '3600000',
        compressionType: 'zstd',
        minInSyncReplicas: '2',
      })
    );
    expect(resource.spec).toEqual({
      config: { 'retention.ms': 3600000, 'compression.type': 'zstd', 'min.insync.replicas': 2 },
    });
  });
});

describe('buildTopicPatch', () => {
  const original = topic({
    partitions: 6,
    replicas: 3,
    config: { 'retention.ms': '3600000', 'compression.type': 'zstd', 'cleanup.policy': 'compact' },
  });
  const form = topicToForm(original);

  it('returns null when nothing changed', () => {
    expect(buildTopicPatch(original, form)).toBeNull();
  });

  it('contains only the changed field', () => {
    expect(buildTopicPatch(original, { ...form, partitions: '12' })).toEqual({
      spec: { partitions: 12 },
    });
  });

  it('never touches config keys the form does not edit', () => {
    const patch = buildTopicPatch(original, { ...form, retentionMs: '7200000' });
    expect(patch).toEqual({ spec: { config: { 'retention.ms': 7200000 } } });
  });

  it('removes a cleared config key with null', () => {
    const patch = buildTopicPatch(original, { ...form, retentionMs: '', compressionType: '' });
    expect(patch).toEqual({
      spec: { config: { 'retention.ms': null, 'compression.type': null } },
    });
  });

  it('adds a config key the topic did not have', () => {
    expect(buildTopicPatch(original, { ...form, minInSyncReplicas: '2' })).toEqual({
      spec: { config: { 'min.insync.replicas': 2 } },
    });
  });

  it('does not rewrite a value that only differs by type or spacing', () => {
    // retention.ms is the string '3600000' on the topic.
    expect(buildTopicPatch(original, { ...form, retentionMs: ' 3600000 ' })).toBeNull();
  });

  it('does not write partitions or replicas to a topic that leaves them to the broker', () => {
    const bare = topic();
    expect(buildTopicPatch(bare, topicToForm(bare))).toBeNull();
  });

  it('sets partitions on a topic that had none', () => {
    const bare = topic();
    expect(buildTopicPatch(bare, { ...topicToForm(bare), partitions: '3' })).toEqual({
      spec: { partitions: 3 },
    });
  });
});
