import { describe, expect, it } from 'vitest';
import type { KafkaInterface } from '../resources/kafka';
import type { KafkaNodePoolInterface } from '../resources/kafkaNodePool';
import type { StrimziPodSetInterface } from '../resources/strimziPodSet';
import { layoutTopology, limitEditing, type PodLike, type TopologyLayout } from './topologyLayout';

function kafka(name: string, spec: Record<string, unknown>, ready = 'True'): KafkaInterface {
  return {
    kind: 'Kafka',
    apiVersion: 'kafka.strimzi.io/v1',
    metadata: { name, namespace: 'prod' },
    spec: { kafka: { listeners: [] }, ...spec },
    status: { conditions: [{ type: 'Ready', status: ready }] },
  } as unknown as KafkaInterface;
}

function pool(
  name: string,
  roles: string[],
  replicas: number,
  nodeIds?: number[]
): KafkaNodePoolInterface {
  return {
    kind: 'KafkaNodePool',
    apiVersion: 'kafka.strimzi.io/v1',
    metadata: { name, namespace: 'prod' },
    spec: { roles, replicas },
    status: nodeIds ? { nodeIds } : {},
  } as unknown as KafkaNodePoolInterface;
}

const podSets = (...names: string[]) =>
  names.map(name => ({ metadata: { name } }) as unknown as StrimziPodSetInterface);

function pod(name: string, ready = true, podIP = '10.0.0.1'): PodLike {
  return {
    metadata: { name },
    status: {
      podIP,
      phase: 'Running',
      conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }],
    },
  };
}

const kinds = (layout: TopologyLayout) => layout.groups.map(g => `${g.kind} ${g.name}`);
const group = (layout: TopologyLayout, id: string) => layout.groups.find(g => g.id === id)!;

interface Rect {
  id: string;
  parentId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Parents come first, every box fits in its parent, and siblings do not overlap. */
function expectWellFormed(layout: TopologyLayout) {
  const boxes: Rect[] = [...layout.groups, ...layout.pods];
  const seen = new Map<string, Rect>();
  for (const box of boxes) {
    if (box.parentId) {
      const parent = seen.get(box.parentId);
      expect(parent, `${box.id} comes after its parent`).toBeDefined();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${box.id} fits in its parent`).toBeLessThanOrEqual(parent!.width);
      expect(box.y + box.height, `${box.id} fits in its parent`).toBeLessThanOrEqual(
        parent!.height
      );
    }
    seen.set(box.id, box);
  }
  for (const a of boxes) {
    for (const b of boxes) {
      if (a !== b && a.parentId === b.parentId) {
        expect(overlap(a, b), `${a.id} and ${b.id} do not overlap`).toBe(false);
      }
    }
  }
}

describe('layoutTopology with node pools', () => {
  const layout = layoutTopology({
    kafka: kafka('main', {}),
    nodePools: [
      pool('brokers', ['broker'], 3, [3, 4, 5]),
      pool('controllers', ['controller'], 3, [0, 1, 2]),
    ],
    podSets: podSets('main-brokers', 'main-controllers'),
    pods: [
      pod('main-controllers-0'),
      pod('main-controllers-1'),
      pod('main-controllers-2', false),
      pod('main-brokers-3'),
    ],
  });

  it('nests the pools in the cluster, controllers first', () => {
    expect(kinds(layout)).toEqual([
      'Namespace prod',
      'Kafka main',
      'KafkaNodePool controllers',
      'StrimziPodSet main-controllers',
      'KafkaNodePool brokers',
      'StrimziPodSet main-brokers',
    ]);
    expectWellFormed(layout);
  });

  it('shows one pod per node ID, with what is known about it', () => {
    const brokers = layout.pods.filter(p => p.parentId === 'podset-main-brokers');
    expect(brokers.map(p => [p.title, p.role, p.ready])).toEqual([
      ['brokers-3', 'Broker', true],
      ['brokers-4', 'Broker', false],
      ['brokers-5', 'Broker', false],
    ]);
    expect(brokers[1]).toMatchObject({ podIP: 'N/A', phase: 'Unknown' });
  });

  it('counts the ready pods of each pod set', () => {
    expect(group(layout, 'podset-main-controllers').detail).toBe('Ready Pods: 2/3');
    expect(group(layout, 'podset-main-brokers').detail).toBe('Ready Pods: 1/3');
  });

  it('lets the cluster and its pools be edited, not the pod sets', () => {
    expect(layout.groups.filter(g => g.edit).map(g => g.edit)).toEqual([
      { kind: 'Kafka', name: 'main' },
      { kind: 'KafkaNodePool', name: 'controllers' },
      { kind: 'KafkaNodePool', name: 'brokers' },
    ]);
  });

  it('gives every pool the width of the widest', () => {
    expect(group(layout, 'pool-controllers').width).toBe(group(layout, 'pool-brokers').width);
  });

  it('reports the readiness of the cluster, and its size only without node pools', () => {
    expect(group(layout, 'cluster')).toMatchObject({
      status: { label: 'Ready' },
      detail: undefined,
    });
  });

  it('widens a pod for a long IP address', () => {
    const wide = layoutTopology({
      kafka: kafka('main', {}),
      nodePools: [pool('brokers', ['broker'], 2, [0, 1])],
      podSets: podSets('main-brokers'),
      pods: [pod('main-brokers-0'), pod('main-brokers-1', true, 'fd00:10:244:1::1234:5678')],
    });
    const [short, long] = wide.pods;
    expect(long.width).toBeGreaterThan(short.width);
    expectWellFormed(wide);
  });
});

describe('layoutTopology', () => {
  it('numbers the nodes from 0 until the operator reports their IDs', () => {
    const layout = layoutTopology({
      kafka: kafka('solo', {}),
      nodePools: [pool('dual', ['controller', 'broker'], 2)],
      podSets: podSets('solo-dual'),
      pods: [],
    });
    expect(layout.pods.map(p => [p.id, p.role])).toEqual([
      ['pod-solo-dual-0', 'Controller + Broker'],
      ['pod-solo-dual-1', 'Controller + Broker'],
    ]);
  });

  it('shows a ZooKeeper cluster without node pools as two pod sets', () => {
    const layout = layoutTopology({
      kafka: kafka('old', { kafka: { replicas: 2, listeners: [] }, zookeeper: { replicas: 3 } }),
      nodePools: [],
      podSets: podSets('old-zookeeper', 'old-kafka'),
      pods: [pod('old-zookeeper-0'), pod('old-kafka-0')],
    });
    expect(kinds(layout)).toEqual([
      'Namespace prod',
      'Kafka old',
      'StrimziPodSet old-zookeeper',
      'StrimziPodSet old-kafka',
    ]);
    expect(group(layout, 'cluster').detail).toBe('Brokers: 2, ZooKeeper: 3');
    expect(layout.pods.map(p => [p.title, p.role])).toEqual([
      ['zookeeper-0', 'ZooKeeper'],
      ['zookeeper-1', 'ZooKeeper'],
      ['zookeeper-2', 'ZooKeeper'],
      ['kafka-0', 'Broker'],
      ['kafka-1', 'Broker'],
    ]);
    expectWellFormed(layout);
  });

  it('shows ZooKeeper next to the node pools of a cluster that has both', () => {
    const layout = layoutTopology({
      kafka: kafka('mixed', { zookeeper: { replicas: 1 } }),
      nodePools: [pool('brokers', ['broker'], 1, [0])],
      podSets: podSets('mixed-zookeeper', 'mixed-brokers'),
      pods: [],
    });
    expect(kinds(layout)).toEqual([
      'Namespace prod',
      'Kafka mixed',
      'StrimziPodSet mixed-zookeeper',
      'KafkaNodePool brokers',
      'StrimziPodSet mixed-brokers',
    ]);
    expectWellFormed(layout);
  });

  it('keeps a node pool whose pod set is missing, as a small box', () => {
    const layout = layoutTopology({
      kafka: kafka('main', {}),
      nodePools: [pool('brokers', ['broker'], 2, [0, 1]), pool('ctl', ['controller'], 1, [2])],
      podSets: podSets('main-ctl'),
      pods: [pod('main-brokers-0')],
    });
    expect(kinds(layout)).toContain('KafkaNodePool brokers');
    expect(kinds(layout)).not.toContain('StrimziPodSet main-brokers');
    expect(layout.pods.map(p => p.title)).toEqual(['ctl-2']);
    expect(group(layout, 'pool-brokers').height).toBeLessThan(group(layout, 'pool-ctl').height);
    expectWellFormed(layout);
  });

  it('shows only the cluster while it has no pod set', () => {
    const layout = layoutTopology({
      kafka: kafka('new', { kafka: { replicas: 3, listeners: [] } }, 'False'),
      nodePools: [],
      podSets: [],
      pods: [],
    });
    expect(kinds(layout)).toEqual(['Namespace prod', 'Kafka new']);
    expect(group(layout, 'cluster')).toMatchObject({
      status: { label: 'Not ready' },
      detail: 'Replicas: 3',
    });
    expectWellFormed(layout);
  });
});

describe('limitEditing', () => {
  it('closes to editing the boxes the user may not edit, and keeps the rest', () => {
    const layout = layoutTopology({
      kafka: kafka('main', { kafka: { listeners: [] } }),
      nodePools: [pool('ctl', ['controller'], 1), pool('brokers', ['broker'], 1)],
      podSets: [],
      pods: [],
    });
    const limited = limitEditing(layout, target => target.name === 'brokers');

    expect(limited.groups.filter(g => g.edit).map(g => g.name)).toEqual(['brokers']);
    expect(limited.groups.map(g => g.id)).toEqual(layout.groups.map(g => g.id));
    expect(limited.pods).toBe(layout.pods);
  });
});
