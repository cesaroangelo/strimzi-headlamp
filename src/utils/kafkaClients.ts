/**
 * The Strimzi resources that use a Kafka cluster as clients: Connect
 * clusters, MirrorMaker 2 and Bridges. They name the cluster only by its
 * bootstrap servers, so that is how they are matched.
 */
import { findKafkaByBootstrap, type Placed } from './bootstrap';
import type { Mirror, MirrorCluster } from './mirrorMaker2';

export interface BootstrapClient extends Placed {
  bootstrapServers: string;
}

export interface MirrorMakerClient extends Placed {
  target?: MirrorCluster;
  mirrors: Mirror[];
}

export interface ClientLists<C, M, B> {
  connects: C[] | null;
  mirrorMakers: M[] | null;
  bridges: B[] | null;
}

export type ClientKind = 'Connect' | 'MirrorMaker 2' | 'Bridge';

/** What the client uses the Kafka cluster for. MirrorMaker 2 copies from a source to a target. */
export type ClientUse = 'Kafka cluster' | 'source' | 'target' | 'source and target';

export interface KafkaClient<T> {
  resource: T;
  kind: ClientKind;
  usesAs: ClientUse;
}

/** The clients of a Kafka cluster: Connect clusters first, then MirrorMaker 2, then Bridges. */
export function kafkaClients<
  C extends BootstrapClient,
  M extends MirrorMakerClient,
  B extends BootstrapClient,
>(kafka: Placed, lists: ClientLists<C, M, B>): Array<KafkaClient<C | M | B>> {
  const uses = (client: Placed, servers: string | undefined) =>
    findKafkaByBootstrap(servers, client, [kafka]) !== undefined;
  const clients: Array<KafkaClient<C | M | B>> = [];

  for (const connect of lists.connects ?? []) {
    if (uses(connect, connect.bootstrapServers)) {
      clients.push({ resource: connect, kind: 'Connect', usesAs: 'Kafka cluster' });
    }
  }
  for (const mm2 of lists.mirrorMakers ?? []) {
    const target = uses(mm2, mm2.target?.bootstrapServers);
    const source = mm2.mirrors.some(mirror => uses(mm2, mirror.source?.bootstrapServers));
    const usesAs = source && target ? 'source and target' : source ? 'source' : 'target';
    if (source || target) clients.push({ resource: mm2, kind: 'MirrorMaker 2', usesAs });
  }
  for (const bridge of lists.bridges ?? []) {
    if (uses(bridge, bridge.bootstrapServers)) {
      clients.push({ resource: bridge, kind: 'Bridge', usesAs: 'Kafka cluster' });
    }
  }
  return clients;
}
