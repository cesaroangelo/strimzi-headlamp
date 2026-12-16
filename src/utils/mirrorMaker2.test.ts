import { describe, expect, it } from 'vitest';
import {
  formatConnectorSummary,
  mirrorMakerConnectors,
  mirrorMakerGroupId,
  mirrorMakerMirrors,
  mirrorMakerTarget,
  summariseConnectors,
  type MirrorMaker2Like,
} from './mirrorMaker2';

/** The `v1` shape: one target, a source in each mirror. */
const v1: MirrorMaker2Like = {
  spec: {
    replicas: 1,
    target: { alias: 'cc', bootstrapServers: 'cc-kafka-bootstrap:9092', groupId: 'mm2' },
    mirrors: [
      {
        source: { alias: 'kraft', bootstrapServers: 'kraft-kafka-bootstrap:9092' },
        sourceConnector: {},
        checkpointConnector: { state: 'paused' },
        topicsPattern: 'orders.*',
        topicsExcludePattern: 'orders-tmp.*',
      },
    ],
  },
};

/** The older shape, only in v1beta2: clusters named by alias. */
const v1beta2: MirrorMaker2Like = {
  spec: {
    connectCluster: 'cc',
    clusters: [
      { alias: 'kraft', bootstrapServers: 'kraft-kafka-bootstrap:9092' },
      { alias: 'cc', bootstrapServers: 'cc-kafka-bootstrap:9092', config: { 'group.id': 'mm2' } },
    ],
    mirrors: [
      {
        sourceCluster: 'kraft',
        targetCluster: 'cc',
        sourceConnector: { pause: true },
        heartbeatConnector: {},
        topicsBlacklistPattern: 'tmp.*',
        groupsBlacklistPattern: 'test.*',
      },
    ],
  },
};

describe('mirrorMakerTarget', () => {
  it('reads the target of either shape', () => {
    const cc = { alias: 'cc', bootstrapServers: 'cc-kafka-bootstrap:9092' };
    expect(mirrorMakerTarget(v1)).toEqual(cc);
    expect(mirrorMakerTarget(v1beta2)).toEqual(cc);
  });

  it('keeps an alias that names no cluster, without servers', () => {
    expect(mirrorMakerTarget({ spec: { connectCluster: 'gone', clusters: [] } })).toEqual({
      alias: 'gone',
      bootstrapServers: undefined,
    });
  });

  it('has none without a spec', () => {
    expect(mirrorMakerTarget({})).toBeUndefined();
  });
});

describe('mirrorMakerGroupId', () => {
  it('reads the Connect group of either shape', () => {
    expect(mirrorMakerGroupId(v1)).toBe('mm2');
    expect(mirrorMakerGroupId(v1beta2)).toBe('mm2');
    expect(mirrorMakerGroupId({ spec: { connectCluster: 'cc' } })).toBeUndefined();
  });
});

describe('mirrorMakerMirrors', () => {
  it('reads a v1 mirror: its source, the one target, patterns and connectors', () => {
    expect(mirrorMakerMirrors(v1)).toEqual([
      {
        source: { alias: 'kraft', bootstrapServers: 'kraft-kafka-bootstrap:9092' },
        target: { alias: 'cc', bootstrapServers: 'cc-kafka-bootstrap:9092' },
        topics: 'orders.*',
        excludedTopics: 'orders-tmp.*',
        groups: undefined,
        excludedGroups: undefined,
        connectors: [
          { name: 'Source', state: 'running' },
          { name: 'Checkpoint', state: 'paused' },
        ],
      },
    ]);
  });

  it('reads an older mirror: aliases, deprecated pause and exclude names', () => {
    const [mirror] = mirrorMakerMirrors(v1beta2);
    expect(mirror.source).toEqual({
      alias: 'kraft',
      bootstrapServers: 'kraft-kafka-bootstrap:9092',
    });
    expect(mirror.target?.alias).toBe('cc');
    expect(mirror.excludedTopics).toBe('tmp.*');
    expect(mirror.excludedGroups).toBe('test.*');
    expect(mirror.connectors).toEqual([
      { name: 'Source', state: 'paused' },
      { name: 'Heartbeat', state: 'running' },
    ]);
  });

  it('reads both shapes mixed, as the last 0.x releases accept', () => {
    const mixed: MirrorMaker2Like = {
      spec: {
        target: { alias: 'cc', bootstrapServers: 'cc:9092' },
        mirrors: [{ source: { alias: 'a', bootstrapServers: 'a:9092' } }],
      },
    };
    expect(mirrorMakerMirrors(mixed)[0]).toMatchObject({
      source: { alias: 'a' },
      target: { alias: 'cc' },
      connectors: [],
    });
  });
});

describe('MirrorMaker 2 connectors', () => {
  const mm2: MirrorMaker2Like = {
    status: {
      connectors: [
        {
          name: 'kraft->cc.MirrorSourceConnector',
          connector: { state: 'RUNNING' },
          tasks: [
            { id: 0, state: 'RUNNING' },
            { id: 1, state: 'FAILED', trace: 'boom' },
          ],
        },
        { name: 'kraft->cc.MirrorCheckpointConnector', connector: { state: 'RUNNING' } },
        { name: 'kraft->cc.MirrorHeartbeatConnector', connector: { state: 'FAILED', trace: 'x' } },
      ],
      autoRestartStatuses: [{ connectorName: 'kraft->cc.MirrorHeartbeatConnector', count: 2 }],
    },
  };

  it('reads the state, tasks and automatic restarts of each', () => {
    const [source, , heartbeat] = mirrorMakerConnectors(mm2);
    expect(source).toMatchObject({ state: 'RUNNING', autoRestarts: undefined });
    expect(source.tasks).toHaveLength(2);
    expect(heartbeat).toMatchObject({ state: 'FAILED', trace: 'x', autoRestarts: 2 });
  });

  it('counts a connector with a failed task as failed', () => {
    const summary = summariseConnectors(mirrorMakerConnectors(mm2));
    expect(summary).toEqual({ total: 3, running: 2, failed: 2 });
    expect(formatConnectorSummary(summary)).toBe('2/3 running, 2 failed');
  });

  it('shows a dash before the operator reports any', () => {
    expect(formatConnectorSummary(summariseConnectors(mirrorMakerConnectors({})))).toBe('-');
  });
});
