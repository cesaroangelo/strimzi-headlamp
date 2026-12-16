/**
 * The Strimzi resources that use a Kafka cluster as clients: Connect
 * clusters, MirrorMaker 2 and Bridges. They name the cluster only by its
 * bootstrap servers, so that is how they are matched.
 */
import { findKafkaByBootstrap, type Placed } from './bootstrap';
import type { Mirror, MirrorCluster } from './mirrorMaker2';

export interface ConnectClient extends Placed {
  bootstrapServers: string;
}

export interface BridgeClient extends Placed {
  bootstrapServers: string;
  producerEnabled: boolean;
  consumerEnabled: boolean;
}

export interface MirrorMakerClient extends Placed {
  target?: MirrorCluster;
  mirrors: Mirror[];
}

/** A connector, linked to its Connect cluster by the `strimzi.io/cluster` label. */
export interface ConnectorOfClient extends Placed {
  connectClusterName: string;
  /** `source` or `sink`, once Kafka Connect has reported it. */
  connectorType?: string;
}

export interface ClientLists<C, M, B, K> {
  connects: C[] | null;
  mirrorMakers: M[] | null;
  bridges: B[] | null;
  connectors: K[] | null;
}

/** Whether a client reads from the Kafka cluster, writes to it, or both. */
export interface Direction {
  reads: boolean;
  writes: boolean;
}

export function formatDirection({ reads, writes }: Direction): string {
  if (reads && writes) return 'Reads from and writes to';
  if (reads) return 'Reads from';
  if (writes) return 'Writes to';
  return '-';
}

export type ClientKind = 'Connect' | 'MirrorMaker 2' | 'Bridge';

export interface KafkaClient<T> {
  resource: T;
  kind: ClientKind;
  direction: Direction;
  /** Why the client reads or writes, such as `source` for MirrorMaker 2. */
  detail: string;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Data direction of a Connect cluster: source connectors write to Kafka,
 * sink connectors read from it.
 */
export function connectDirection(types: Array<string | undefined>): {
  direction: Direction;
  detail: string;
} {
  const sources = types.filter(type => type?.toLowerCase() === 'source').length;
  const sinks = types.filter(type => type?.toLowerCase() === 'sink').length;
  const unknown = types.length - sources - sinks;
  const parts = [
    sources > 0 && `${sources} source`,
    sinks > 0 && `${sinks} sink`,
    unknown > 0 && `${unknown} not reported yet`,
  ].filter(Boolean);
  return {
    direction: { reads: sinks > 0, writes: sources > 0 },
    detail:
      types.length === 0
        ? 'No connectors'
        : `${parts.join(', ')} (${plural(types.length, 'connector')})`,
  };
}

/** Data direction of a Bridge: its producer writes to Kafka, its consumer reads from it. */
export function bridgeDirection(bridge: { producerEnabled: boolean; consumerEnabled: boolean }) {
  const parts = [bridge.producerEnabled && 'producer', bridge.consumerEnabled && 'consumer'];
  return {
    direction: { reads: bridge.consumerEnabled, writes: bridge.producerEnabled },
    detail: parts.filter(Boolean).join(' and ') || 'Producer and consumer off',
  };
}

/**
 * The clients of a Kafka cluster, with the direction of their data: Connect
 * clusters first, then MirrorMaker 2, then Bridges.
 */
export function kafkaClients<
  C extends ConnectClient,
  M extends MirrorMakerClient,
  B extends BridgeClient,
  K extends ConnectorOfClient,
>(kafka: Placed, lists: ClientLists<C, M, B, K>): Array<KafkaClient<C | M | B>> {
  const uses = (client: Placed, servers: string | undefined) =>
    findKafkaByBootstrap(servers, client, [kafka]) !== undefined;
  const clients: Array<KafkaClient<C | M | B>> = [];

  for (const connect of lists.connects ?? []) {
    if (!uses(connect, connect.bootstrapServers)) continue;
    const types = (lists.connectors ?? [])
      .filter(
        connector =>
          connector.connectClusterName === connect.metadata.name &&
          connector.metadata.namespace === connect.metadata.namespace &&
          (connector.cluster ?? '') === (connect.cluster ?? '')
      )
      .map(connector => connector.connectorType);
    clients.push({ resource: connect, kind: 'Connect', ...connectDirection(types) });
  }
  for (const mm2 of lists.mirrorMakers ?? []) {
    const writes = uses(mm2, mm2.target?.bootstrapServers);
    const reads = mm2.mirrors.some(mirror => uses(mm2, mirror.source?.bootstrapServers));
    if (!reads && !writes) continue;
    const detail = reads && writes ? 'source and target' : reads ? 'source' : 'target';
    clients.push({ resource: mm2, kind: 'MirrorMaker 2', direction: { reads, writes }, detail });
  }
  for (const bridge of lists.bridges ?? []) {
    if (uses(bridge, bridge.bootstrapServers)) {
      clients.push({ resource: bridge, kind: 'Bridge', ...bridgeDirection(bridge) });
    }
  }
  return clients;
}
