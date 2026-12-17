/** A Kafka cluster, or a client of one, as the map sees it. */
export interface Placed {
  cluster?: string;
  metadata: { name: string; namespace?: string };
}

/**
 * The Kafka cluster that bootstrap servers point to, when they name a
 * bootstrap Service Strimzi creates for it: `<cluster>-kafka-bootstrap`, or
 * `<cluster>-kafka-<listener>-bootstrap` for a listener of its own, with or
 * without `.<namespace>.svc…`. Connect, MirrorMaker 2 and the Bridge name
 * their Kafka cluster only this way. Servers outside the Kubernetes cluster
 * match nothing.
 */
export function findKafkaByBootstrap<T extends Placed>(
  bootstrapServers: string | undefined,
  client: Placed,
  kafkas: T[] | null
): T | undefined {
  if (!bootstrapServers || !kafkas) return undefined;
  for (const server of bootstrapServers.split(',')) {
    const host = server.trim().toLowerCase().replace(/:\d+$/, '');
    const [service, namespace = client.metadata.namespace] = host.split('.');
    if (!service.endsWith('-bootstrap')) continue;
    const candidates = kafkas.filter(
      kafka =>
        (kafka.cluster ?? '') === (client.cluster ?? '') && kafka.metadata.namespace === namespace
    );
    // The shared Service first. A cluster name can itself contain "-kafka-",
    // so for a listener's Service the longest matching name wins.
    const found =
      candidates.find(kafka => service === `${kafka.metadata.name}-kafka-bootstrap`) ??
      candidates
        .filter(kafka => service.startsWith(`${kafka.metadata.name}-kafka-`))
        .sort((a, b) => b.metadata.name.length - a.metadata.name.length)[0];
    if (found) return found;
  }
  return undefined;
}
