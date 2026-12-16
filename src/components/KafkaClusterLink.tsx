import React from 'react';
import { Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka } from '../resources/kafka';
import { findKafkaByBootstrap, type Placed } from '../utils/bootstrap';

export interface KafkaClusterLinkProps {
  /** The client: its Kubernetes cluster and namespace scope the search. */
  client: Placed;
  /** Bootstrap servers the client connects to. */
  servers: string | undefined;
  /** Shown when they name no Kafka cluster in view, such as one outside Kubernetes. */
  fallback?: React.ReactNode;
}

function Match({
  client,
  servers,
  fallback = '-',
  kafkas,
}: KafkaClusterLinkProps & {
  kafkas: Kafka[] | null;
}) {
  const kafka = findKafkaByBootstrap(servers, client, kafkas);
  return kafka ? <Link kubeObject={kafka}>{kafka.metadata.name}</Link> : <>{fallback}</>;
}

function InClientNamespace(props: KafkaClusterLinkProps) {
  const [kafkas] = Kafka.useList({
    cluster: props.client.cluster,
    namespace: props.client.metadata.namespace,
  });
  return <Match {...props} kafkas={kafkas} />;
}

/**
 * Link to the Strimzi Kafka cluster that bootstrap servers name. Kafka
 * clusters are read in every namespace the user may list, as a client can
 * use one in another namespace; when that is refused, in the client's own.
 */
export function KafkaClusterLink(props: KafkaClusterLinkProps) {
  const [kafkas, error] = Kafka.useList({ cluster: props.client.cluster });
  if ((error as { status?: number } | null)?.status === 403) {
    return <InClientNamespace {...props} />;
  }
  return <Match {...props} kafkas={kafkas} />;
}
