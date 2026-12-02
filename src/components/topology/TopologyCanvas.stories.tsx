import { Meta, StoryObj } from '@storybook/react';
import type { KafkaInterface } from '../../resources/kafka';
import type { KafkaNodePoolInterface } from '../../resources/kafkaNodePool';
import type { StrimziPodSetInterface } from '../../resources/strimziPodSet';
import { layoutTopology, type PodLike, type TopologyInput } from '../../utils/topologyLayout';
import { TopologyCanvas } from './TopologyCanvas';

/**
 * The topology graph, drawn from mock resources. In Headlamp,
 * KafkaClusterTopology reads the same resources live from the cluster.
 */
const meta: Meta<typeof TopologyCanvas> = {
  title: 'strimzi/KafkaClusterTopology',
  component: TopologyCanvas,
};
export default meta;

type Story = StoryObj<typeof TopologyCanvas>;

const ready = (status = true) => ({
  conditions: [{ type: 'Ready', status: status ? 'True' : 'False' }],
});

function kafka(name: string, spec: Record<string, unknown>): KafkaInterface {
  return {
    kind: 'Kafka',
    apiVersion: 'kafka.strimzi.io/v1',
    metadata: { name, namespace: 'kafka' },
    spec: { kafka: { listeners: [] }, ...spec },
    status: ready(),
  } as unknown as KafkaInterface;
}

function pool(name: string, roles: string[], nodeIds: number[]): KafkaNodePoolInterface {
  return {
    kind: 'KafkaNodePool',
    apiVersion: 'kafka.strimzi.io/v1',
    metadata: { name, namespace: 'kafka' },
    spec: { roles, replicas: nodeIds.length },
    status: { nodeIds },
  } as unknown as KafkaNodePoolInterface;
}

const podSets = (...names: string[]) =>
  names.map(name => ({ metadata: { name } }) as unknown as StrimziPodSetInterface);

const pod = (name: string, index: number, isReady = true): PodLike => ({
  metadata: { name },
  status: { podIP: `10.244.0.${index + 10}`, phase: 'Running', ...ready(isReady) },
});

const story = (input: TopologyInput): Story => ({
  args: { layout: layoutTopology(input), onEdit: () => undefined },
});

export const NodePools = story({
  kafka: kafka('my-cluster', {}),
  nodePools: [
    pool('controllers', ['controller'], [0, 1, 2]),
    pool('brokers', ['broker'], [3, 4, 5]),
  ],
  podSets: podSets('my-cluster-controllers', 'my-cluster-brokers'),
  pods: [
    pod('my-cluster-controllers-0', 0),
    pod('my-cluster-controllers-1', 1),
    pod('my-cluster-controllers-2', 2),
    pod('my-cluster-brokers-3', 3),
    pod('my-cluster-brokers-4', 4, false),
    pod('my-cluster-brokers-5', 5),
  ],
});

export const SingleNode = story({
  kafka: kafka('dev', {}),
  nodePools: [pool('dual-role', ['controller', 'broker'], [0])],
  podSets: podSets('dev-dual-role'),
  pods: [pod('dev-dual-role-0', 0)],
});

export const ZooKeeper = story({
  kafka: kafka('legacy', { kafka: { replicas: 3, listeners: [] }, zookeeper: { replicas: 3 } }),
  nodePools: [],
  podSets: podSets('legacy-zookeeper', 'legacy-kafka'),
  pods: [0, 1, 2].flatMap(i => [pod(`legacy-zookeeper-${i}`, i), pod(`legacy-kafka-${i}`, i + 3)]),
});

export const ReadOnly: Story = { args: { ...SingleNode.args, onEdit: undefined } };
