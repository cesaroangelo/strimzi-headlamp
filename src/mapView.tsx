import { Icon } from '@iconify/react';
import React, { useMemo } from 'react';
import { GraphNode } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { KafkaDetail } from './components/kafkas/Detail';
import { KafkaNodePoolDetail } from './components/nodepools/Detail';
import { KafkaRebalanceDetail } from './components/rebalances/Detail';
import { KafkaConnectDetail } from './components/connects/Detail';
import { KafkaConnectorDetail } from './components/connectors/Detail';
import { KafkaMirrorMaker2Detail } from './components/mirrormaker2s/Detail';
import { KafkaBridgeDetail } from './components/bridges/Detail';
import { KafkaTopicDetail } from './components/topics/Detail';
import { KafkaUserDetail } from './components/users/Detail';
import { StrimziErrorBoundary } from './components/StrimziErrorBoundary';
import { Kafka } from './resources/kafka';
import { KafkaConnect } from './resources/kafkaConnect';
import { KafkaConnector } from './resources/kafkaConnector';
import { KafkaMirrorMaker2 } from './resources/kafkaMirrorMaker2';
import { KafkaBridge } from './resources/kafkaBridge';
import { KafkaNodePool } from './resources/kafkaNodePool';
import { KafkaRebalance } from './resources/kafkaRebalance';
import { KafkaTopic } from './resources/kafkaTopic';
import { KafkaUser } from './resources/kafkaUser';
import { findKafkaByBootstrap, type Placed } from './utils/bootstrap';
import { findOwner } from './utils/clusters';

const STRIMZI_BLUE = 'rgb(0, 132, 255)';

type KubeLike = { metadata: { uid: string } };

const makeEdge = (from: KubeLike, to: KubeLike) => ({
  id: `${from.metadata.uid}-${to.metadata.uid}`,
  source: from.metadata.uid,
  target: to.metadata.uid,
});

type Edge = ReturnType<typeof makeEdge>;

/**
 * The items of a list, empty when it failed. A source whose data stays null
 * keeps the whole map loading: Headlamp waits 15 seconds for it, older
 * versions forever. A user who may not list a Strimzi kind would hit that.
 */
function itemsOrEmpty<T>([items, error]: readonly [T[] | null, unknown]): T[] | null {
  return items ?? (error ? NO_ITEMS : null);
}

/** One shared empty list, so the sources' memos see no change on each render. */
const NO_ITEMS: never[] = [];

/**
 * Edges from a Kafka client, such as Connect, to the Kafka clusters its
 * bootstrap servers name, each once. These clients have no
 * `strimzi.io/cluster` label to follow.
 */
function bootstrapEdges<K extends KubeLike & Placed>(
  client: KubeLike & Placed,
  servers: Array<string | undefined>,
  kafkas: K[] | null
): Edge[] {
  const edges = new Map<string, Edge>();
  for (const bootstrap of servers) {
    const kafka = findKafkaByBootstrap(bootstrap, client, kafkas);
    if (kafka) {
      const edge = makeEdge(client, kafka);
      edges.set(edge.id, edge);
    }
  }
  return [...edges.values()];
}

type DetailComponent = React.ComponentType<{ node: GraphNode }>;

/**
 * The side panel of a map node: the resource's detail page. Built once per
 * kind: a component made again on each data update would be a new type to
 * React, which would remount the panel and close any dialog open in it.
 */
function makeDetailsComponent(
  Detail: React.ComponentType<{ namespace?: string; name?: string; cluster?: string }>
): DetailComponent {
  return function NodeDetails({ node }: { node: GraphNode }) {
    const meta = node.kubeObject?.jsonData?.metadata;
    if (!meta) return null;
    // The map can show several clusters, so say which one the node is on.
    // The boundary keeps an error in the panel from breaking the whole map.
    return (
      <StrimziErrorBoundary key={meta.uid}>
        <Detail namespace={meta.namespace} name={meta.name} cluster={node.kubeObject?.cluster} />
      </StrimziErrorBoundary>
    );
  };
}

const KafkaNodeDetails = makeDetailsComponent(KafkaDetail);
const PoolNodeDetails = makeDetailsComponent(KafkaNodePoolDetail);
const TopicNodeDetails = makeDetailsComponent(KafkaTopicDetail);
const UserNodeDetails = makeDetailsComponent(KafkaUserDetail);
const ConnectNodeDetails = makeDetailsComponent(KafkaConnectDetail);
const ConnectorNodeDetails = makeDetailsComponent(KafkaConnectorDetail);
const RebalanceNodeDetails = makeDetailsComponent(KafkaRebalanceDetail);
const MirrorMakerNodeDetails = makeDetailsComponent(KafkaMirrorMaker2Detail);
const BridgeNodeDetails = makeDetailsComponent(KafkaBridgeDetail);

const kafkaIcon = (
  <Icon icon="mdi:server-network" width="100%" height="100%" color={STRIMZI_BLUE} />
);
const nodePoolIcon = <Icon icon="mdi:server" width="100%" height="100%" color={STRIMZI_BLUE} />;
const topicIcon = <Icon icon="mdi:file-tree" width="100%" height="100%" color={STRIMZI_BLUE} />;
const userIcon = <Icon icon="mdi:account-key" width="100%" height="100%" color={STRIMZI_BLUE} />;
const connectIcon = (
  <Icon icon="mdi:transit-connection-variant" width="100%" height="100%" color={STRIMZI_BLUE} />
);
const connectorIcon = (
  <Icon icon="mdi:swap-horizontal" width="100%" height="100%" color={STRIMZI_BLUE} />
);
const mirrorMakerIcon = (
  <Icon icon="mdi:mirror-variant" width="100%" height="100%" color={STRIMZI_BLUE} />
);
const bridgeIcon = <Icon icon="mdi:bridge" width="100%" height="100%" color={STRIMZI_BLUE} />;

/**
 * Strimzi 1.0+ retires the v1beta2 API and serves the CRDs as v1. The resource
 * classes declare both versions, so Headlamp negotiates the one the cluster
 * actually serves and the map works on old and new clusters alike.
 */
const kafkaSource = {
  id: 'strimzi-kafkas',
  label: 'Kafka clusters',
  icon: kafkaIcon,
  useData() {
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!kafkas) return null;
      const nodes = kafkas.map(k => ({
        id: k.metadata.uid,
        kubeObject: k,
        weight: 3000,
        detailsComponent: KafkaNodeDetails,
      }));
      return { nodes };
    }, [kafkas]);
  },
};

const kafkaNodePoolSource = {
  id: 'strimzi-kafka-node-pools',
  label: 'Kafka node pools',
  icon: nodePoolIcon,
  useData() {
    const pools = itemsOrEmpty(KafkaNodePool.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!pools) return null;
      const nodes = pools.map(p => ({
        id: p.metadata.uid,
        kubeObject: p,
        weight: 2000,
        detailsComponent: PoolNodeDetails,
      }));
      const edges = pools
        .map(p => {
          const cluster = findOwner(p, kafkas);
          return cluster ? makeEdge(p, cluster) : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);
      return { nodes, edges };
    }, [pools, kafkas]);
  },
};

const kafkaTopicSource = {
  id: 'strimzi-kafka-topics',
  label: 'Kafka topics',
  icon: topicIcon,
  useData() {
    const topics = itemsOrEmpty(KafkaTopic.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!topics) return null;
      const nodes = topics.map(t => ({
        id: t.metadata.uid,
        kubeObject: t,
        weight: 1000,
        detailsComponent: TopicNodeDetails,
      }));

      const edges = topics
        .map(t => {
          const cluster = findOwner(t, kafkas);
          return cluster ? makeEdge(t, cluster) : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      return { nodes, edges };
    }, [topics, kafkas]);
  },
};

const rebalanceIcon = (
  <Icon icon="mdi:scale-balance" width="100%" height="100%" color={STRIMZI_BLUE} />
);
const kafkaRebalanceSource = {
  id: 'strimzi-kafka-rebalances',
  label: 'Kafka rebalances',
  icon: rebalanceIcon,
  useData() {
    const rebalances = itemsOrEmpty(KafkaRebalance.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!rebalances) return null;
      const nodes = rebalances.map(r => ({
        id: r.metadata.uid,
        kubeObject: r,
        weight: 1000,
        detailsComponent: RebalanceNodeDetails,
      }));

      const edges = rebalances
        .map(r => {
          const cluster = findOwner(r, kafkas);
          return cluster ? makeEdge(r, cluster) : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      return { nodes, edges };
    }, [rebalances, kafkas]);
  },
};

const kafkaUserSource = {
  id: 'strimzi-kafka-users',
  label: 'Kafka users',
  icon: userIcon,
  useData() {
    const users = itemsOrEmpty(KafkaUser.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!users) return null;
      const nodes = users.map(u => ({
        id: u.metadata.uid,
        kubeObject: u,
        weight: 1000,
        detailsComponent: UserNodeDetails,
      }));

      const edges = users
        .map(u => {
          const cluster = findOwner(u, kafkas);
          return cluster ? makeEdge(u, cluster) : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      return { nodes, edges };
    }, [users, kafkas]);
  },
};

const kafkaConnectSource = {
  id: 'strimzi-kafka-connects',
  label: 'Kafka Connect clusters',
  icon: connectIcon,
  useData() {
    const connects = itemsOrEmpty(KafkaConnect.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!connects) return null;
      const nodes = connects.map(c => ({
        id: c.metadata.uid,
        kubeObject: c,
        weight: 2500,
        detailsComponent: ConnectNodeDetails,
      }));
      const edges = connects.flatMap(c => bootstrapEdges(c, [c.bootstrapServers], kafkas));
      return { nodes, edges };
    }, [connects, kafkas]);
  },
};

const kafkaMirrorMaker2Source = {
  id: 'strimzi-kafka-mirrormaker2s',
  label: 'Kafka MirrorMaker 2',
  icon: mirrorMakerIcon,
  useData() {
    const mirrorMakers = itemsOrEmpty(KafkaMirrorMaker2.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!mirrorMakers) return null;
      const nodes = mirrorMakers.map(m => ({
        id: m.metadata.uid,
        kubeObject: m,
        weight: 2500,
        detailsComponent: MirrorMakerNodeDetails,
      }));
      // Linked to the target and to each source on the same Kubernetes cluster.
      const edges = mirrorMakers.flatMap(m =>
        bootstrapEdges(
          m,
          [m.target?.bootstrapServers, ...m.mirrors.map(mirror => mirror.source?.bootstrapServers)],
          kafkas
        )
      );
      return { nodes, edges };
    }, [mirrorMakers, kafkas]);
  },
};

const kafkaBridgeSource = {
  id: 'strimzi-kafka-bridges',
  label: 'Kafka Bridges',
  icon: bridgeIcon,
  useData() {
    const bridges = itemsOrEmpty(KafkaBridge.useList());
    const kafkas = itemsOrEmpty(Kafka.useList());
    return useMemo(() => {
      if (!bridges) return null;
      const nodes = bridges.map(b => ({
        id: b.metadata.uid,
        kubeObject: b,
        weight: 2000,
        detailsComponent: BridgeNodeDetails,
      }));
      const edges = bridges.flatMap(b => bootstrapEdges(b, [b.bootstrapServers], kafkas));
      return { nodes, edges };
    }, [bridges, kafkas]);
  },
};

const kafkaConnectorSource = {
  id: 'strimzi-kafka-connectors',
  label: 'Kafka connectors',
  icon: connectorIcon,
  useData() {
    const connectors = itemsOrEmpty(KafkaConnector.useList());
    const connects = itemsOrEmpty(KafkaConnect.useList());
    return useMemo(() => {
      if (!connectors) return null;
      const nodes = connectors.map(c => ({
        id: c.metadata.uid,
        kubeObject: c,
        weight: 1000,
        detailsComponent: ConnectorNodeDetails,
      }));

      const edges = connectors
        .map(c => {
          const connect = findOwner(c, connects);
          return connect ? makeEdge(c, connect) : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      return { nodes, edges };
    }, [connectors, connects]);
  },
};

export const strimziSource = {
  id: 'strimzi',
  label: 'Strimzi',
  icon: kafkaIcon,
  sources: [
    kafkaSource,
    kafkaNodePoolSource,
    kafkaTopicSource,
    kafkaUserSource,
    kafkaConnectSource,
    kafkaConnectorSource,
    kafkaRebalanceSource,
    kafkaMirrorMaker2Source,
    kafkaBridgeSource,
  ],
};
