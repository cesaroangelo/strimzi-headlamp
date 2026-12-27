/**
 * Layout of the topology graph: which boxes it shows and where.
 *
 * The graph nests boxes: namespace → Kafka cluster → sections. A section is
 * a pod set with its pods, inside its node pool when it has one. ZooKeeper
 * comes first, then the node pools (controllers before brokers), or the
 * cluster's own pod set when it has no node pools.
 *
 * Positions are relative to the parent box, as React Flow expects.
 */
import type { KafkaInterface } from '../resources/kafka';
import type { KafkaNodePoolInterface } from '../resources/kafkaNodePool';
import type { StrimziPodSetInterface } from '../resources/strimziPodSet';
import { resourceStatus, type ReadyChipProps } from './readyChip';

const TOPOLOGY_LAYOUT = {
  /** Space for the label at the top of a box, before its content. */
  CLUSTER_LABEL_HEIGHT: 85,
  POOL_PADDING: { top: 110, right: 30, bottom: 30, left: 30 },
  POD_SET_PADDING: { top: 120, right: 30, bottom: 30, left: 30 },
  NAMESPACE_PADDING: 30,
  NAMESPACE_LABEL_HEIGHT: 70,

  CLUSTER_MIN_WIDTH: 300,
  CLUSTER_MARGIN_X: 80,
  CLUSTER_MARGIN_TOP: 40,
  CLUSTER_MARGIN_BOTTOM: 40,
  SECTION_MIN_WIDTH: 260,
  SECTION_SPACING: 30,

  POD_MIN_WIDTH: 200,
  POD_HEIGHT: 190,
  POD_SPACING: 20,
  /** Icon, gap and padding around a pod's text. */
  POD_CHROME_WIDTH: 96,
  /** Average width of one character of a pod's text. */
  POD_CHAR_WIDTH: 8,
} as const;

export interface PodLike {
  metadata?: { name?: string };
  status?: {
    podIP?: string;
    phase?: string;
    conditions?: Array<{ type: string; status: string }>;
  };
}

export interface TopologyInput {
  kafka: KafkaInterface;
  nodePools: KafkaNodePoolInterface[];
  podSets: StrimziPodSetInterface[];
  pods: PodLike[];
}

/** A resource the user can open in the editor from the graph. */
export interface EditTarget {
  kind: 'Kafka' | 'KafkaNodePool';
  name: string;
}

interface Box {
  id: string;
  /** Box this one sits in. Its position is relative to that box. */
  parentId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GroupBox extends Box {
  kind: 'Namespace' | 'Kafka' | 'KafkaNodePool' | 'StrimziPodSet';
  name: string;
  /** Short line under the name, such as the number of replicas. */
  detail?: string;
  /** Status of the Kafka cluster, as the lists show it. Only the Kafka box has it. */
  status?: ReadyChipProps;
  edit?: EditTarget;
}

export interface PodBox extends Box {
  parentId: string;
  title: string;
  nodeId: number;
  role: string;
  podIP: string;
  phase: string;
  ready: boolean;
}

/** Parents come before their children, as React Flow requires. */
export interface TopologyLayout {
  groups: GroupBox[];
  pods: PodBox[];
}

interface Member {
  podName: string;
  title: string;
  nodeId: number;
  role: string;
}

interface Section {
  pool?: { name: string; replicas: number };
  podSetName: string;
  members: Member[];
}

const range = (count: number) => Array.from({ length: Math.max(count, 0) }, (_, i) => i);

function roleOf(roles: string[]): string {
  const controller = roles.includes('controller');
  if (controller && roles.includes('broker')) return 'Controller + Broker';
  return controller ? 'Controller' : 'Broker';
}

/** Controllers (and dual-role pools) first, brokers last. */
function poolRank(roles: string[]): number {
  if (roles.includes('controller')) return 0;
  return roles.includes('broker') ? 2 : 1;
}

function sectionsOf(kafka: KafkaInterface, nodePools: KafkaNodePoolInterface[]): Section[] {
  const cluster = kafka.metadata.name;
  const zookeeper = kafka.spec?.zookeeper;
  const sections: Section[] = [];

  if (zookeeper) {
    sections.push({
      podSetName: `${cluster}-zookeeper`,
      members: range(zookeeper.replicas ?? 0).map(i => ({
        podName: `${cluster}-zookeeper-${i}`,
        title: `zookeeper-${i}`,
        nodeId: i,
        role: 'ZooKeeper',
      })),
    });
  }

  if (nodePools.length > 0) {
    const sorted = [...nodePools].sort(
      (a, b) => poolRank(a.spec?.roles ?? []) - poolRank(b.spec?.roles ?? [])
    );
    for (const pool of sorted) {
      const name = pool.metadata.name;
      const replicas = pool.spec?.replicas ?? 0;
      const role = roleOf(pool.spec?.roles ?? []);
      // The operator reports the IDs it gave; before that, they start at 0.
      const nodeIds = pool.status?.nodeIds ?? range(replicas);
      sections.push({
        pool: { name, replicas },
        podSetName: `${cluster}-${name}`,
        members: nodeIds.map(id => ({
          podName: `${cluster}-${name}-${id}`,
          title: `${name}-${id}`,
          nodeId: id,
          role,
        })),
      });
    }
  } else {
    sections.push({
      podSetName: `${cluster}-kafka`,
      members: range(kafka.spec?.kafka?.replicas ?? 0).map(i => ({
        podName: `${cluster}-kafka-${i}`,
        title: `kafka-${i}`,
        nodeId: i,
        role: zookeeper ? 'Broker' : 'Controller + Broker',
      })),
    });
  }
  return sections;
}

function isPodReady(pod: PodLike | undefined): boolean {
  return pod?.status?.conditions?.find(c => c.type === 'Ready')?.status === 'True';
}

/** Wide enough for the longest line the pod box shows. */
function podWidth(member: Member, podIP: string, phase: string): number {
  const L = TOPOLOGY_LAYOUT;
  const lines = [
    `Pod: ${member.title}`,
    `ID: ${member.nodeId}`,
    `Role: ${member.role}`,
    `IP: ${podIP}`,
    `Phase: ${phase}`,
    'Not ready',
  ];
  const longest = Math.max(...lines.map(line => line.length));
  return Math.max(L.POD_MIN_WIDTH, L.POD_CHROME_WIDTH + longest * L.POD_CHAR_WIDTH);
}

export function layoutTopology({ kafka, nodePools, podSets, pods }: TopologyInput): TopologyLayout {
  const L = TOPOLOGY_LAYOUT;
  const clusterName = kafka.metadata.name;
  const podsByName = new Map(pods.map(pod => [pod.metadata?.name, pod]));
  const podSetNames = new Set(podSets.map(set => set.metadata.name));

  // Measure every section first: they all take the width of the widest.
  const measured = sectionsOf(kafka, nodePools).flatMap(section => {
    const hasPodSet = podSetNames.has(section.podSetName);
    // Without its pod set, a section has nothing to show but its node pool.
    if (!hasPodSet && !section.pool) return [];

    const members = section.members.map(member => {
      const pod = podsByName.get(member.podName);
      const podIP = pod?.status?.podIP || 'N/A';
      const phase = pod?.status?.phase || 'Unknown';
      return {
        ...member,
        podIP,
        phase,
        ready: isPodReady(pod),
        width: podWidth(member, podIP, phase),
      };
    });
    const podsWidth =
      members.reduce((sum, member) => sum + member.width, 0) +
      Math.max(members.length - 1, 0) * L.POD_SPACING;
    const podSetWidth = L.POD_SET_PADDING.left + podsWidth + L.POD_SET_PADDING.right;
    const podSetHeight = L.POD_SET_PADDING.top + L.POD_HEIGHT + L.POD_SET_PADDING.bottom;

    const pad = L.POOL_PADDING;
    const width = section.pool ? pad.left + (hasPodSet ? podSetWidth : 0) + pad.right : podSetWidth;
    const height = section.pool
      ? pad.top + (hasPodSet ? podSetHeight : 0) + pad.bottom
      : podSetHeight;
    return [{ section, hasPodSet, members, podSetHeight, width, height }];
  });

  const sectionWidth = Math.max(L.SECTION_MIN_WIDTH, ...measured.map(s => s.width));
  const clusterWidth = Math.max(sectionWidth + L.CLUSTER_MARGIN_X, L.CLUSTER_MIN_WIDTH);
  const sectionX = (clusterWidth - sectionWidth) / 2;

  const sectionGroups: GroupBox[] = [];
  const podBoxes: PodBox[] = [];
  let y = L.CLUSTER_LABEL_HEIGHT + L.CLUSTER_MARGIN_TOP;

  for (const { section, hasPodSet, members, podSetHeight, height } of measured) {
    let podSetBox: Box = {
      id: `podset-${section.podSetName}`,
      parentId: 'cluster',
      x: sectionX,
      y,
      width: sectionWidth,
      height: podSetHeight,
    };

    if (section.pool) {
      const poolId = `pool-${section.pool.name}`;
      sectionGroups.push({
        id: poolId,
        parentId: 'cluster',
        kind: 'KafkaNodePool',
        name: section.pool.name,
        detail: `Replicas: ${section.pool.replicas}`,
        edit: { kind: 'KafkaNodePool', name: section.pool.name },
        x: sectionX,
        y,
        width: sectionWidth,
        height,
      });
      const pad = L.POOL_PADDING;
      podSetBox = {
        ...podSetBox,
        parentId: poolId,
        x: pad.left,
        y: pad.top,
        width: sectionWidth - pad.left - pad.right,
      };
    }

    if (hasPodSet) {
      const readyCount = members.filter(member => member.ready).length;
      sectionGroups.push({
        ...podSetBox,
        kind: 'StrimziPodSet',
        name: section.podSetName,
        detail: `Ready Pods: ${readyCount}/${members.length}`,
      });
      let x = L.POD_SET_PADDING.left;
      for (const member of members) {
        podBoxes.push({
          id: `pod-${member.podName}`,
          parentId: podSetBox.id,
          x,
          y: L.POD_SET_PADDING.top,
          width: member.width,
          height: L.POD_HEIGHT,
          title: member.title,
          nodeId: member.nodeId,
          role: member.role,
          podIP: member.podIP,
          phase: member.phase,
          ready: member.ready,
        });
        x += member.width + L.POD_SPACING;
      }
    }

    y += height + L.SECTION_SPACING;
  }

  const contentBottom = measured.length > 0 ? y - L.SECTION_SPACING : y;
  const clusterHeight = contentBottom + L.CLUSTER_MARGIN_BOTTOM;

  const replicas = kafka.spec?.kafka?.replicas ?? 0;
  const zookeeper = kafka.spec?.zookeeper;
  let clusterDetail: string | undefined;
  if (nodePools.length === 0) {
    clusterDetail = zookeeper
      ? `Brokers: ${replicas}, ZooKeeper: ${zookeeper.replicas ?? 0}`
      : `Replicas: ${replicas}`;
  }

  const namespace: GroupBox = {
    id: 'namespace',
    kind: 'Namespace',
    name: kafka.metadata.namespace ?? '',
    x: 0,
    y: 0,
    width: clusterWidth + L.NAMESPACE_PADDING * 2,
    height: L.NAMESPACE_LABEL_HEIGHT + clusterHeight + L.NAMESPACE_PADDING,
  };
  const cluster: GroupBox = {
    id: 'cluster',
    parentId: 'namespace',
    kind: 'Kafka',
    name: clusterName,
    detail: clusterDetail,
    status: resourceStatus(kafka),
    edit: { kind: 'Kafka', name: clusterName },
    x: L.NAMESPACE_PADDING,
    y: L.NAMESPACE_LABEL_HEIGHT,
    width: clusterWidth,
    height: clusterHeight,
  };

  return { groups: [namespace, cluster, ...sectionGroups], pods: podBoxes };
}

/** The layout with only the boxes the user may edit open to editing. */
export function limitEditing(
  layout: TopologyLayout,
  mayEdit: (target: EditTarget) => boolean
): TopologyLayout {
  return {
    ...layout,
    groups: layout.groups.map(group =>
      group.edit && !mayEdit(group.edit) ? { ...group, edit: undefined } : group
    ),
  };
}
