import React from 'react';
import { Alert } from '@mui/material';
import { Link, SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { Kafka } from '../../resources/kafka';
import { KafkaBridge } from '../../resources/kafkaBridge';
import { KafkaConnect } from '../../resources/kafkaConnect';
import { KafkaConnector } from '../../resources/kafkaConnector';
import { KafkaMirrorMaker2 } from '../../resources/kafkaMirrorMaker2';
import { getErrorMessage } from '../../utils/errors';
import { formatDirection, kafkaClients, type KafkaClient } from '../../utils/kafkaClients';
import { ReadyChip } from '../ReadyChip';

type Client = KafkaClient<KafkaConnect | KafkaMirrorMaker2 | KafkaBridge>;
type ListError = { status?: number; message?: string } | null;

const KINDS = ['Connect clusters', 'MirrorMaker 2', 'Bridges', 'connectors'];

/**
 * The three kinds of client, and the connectors that tell which way a
 * Connect cluster moves data, in every namespace the user may list, or in one.
 */
function useClientLists(kafka: Kafka, namespace?: string) {
  const query = { cluster: kafka.cluster, namespace };
  const [connects, connectsError] = KafkaConnect.useList(query);
  const [mirrorMakers, mirrorMakersError] = KafkaMirrorMaker2.useList(query);
  const [bridges, bridgesError] = KafkaBridge.useList(query);
  const [connectors, connectorsError] = KafkaConnector.useList(query);
  const lists = [connects, mirrorMakers, bridges, connectors];
  const errors: ListError[] = [connectsError, mirrorMakersError, bridgesError, connectorsError];
  const loading = lists.some((list, i) => !list && !errors[i]);
  return { lists: { connects, mirrorMakers, bridges, connectors }, errors, loading };
}

/** A failed list, or null. 404 means the kind is not installed, which is no error here. */
function listErrorMessage(what: string, error: ListError): string | null {
  if (!error || error.status === 404) return null;
  if (error.status === 403) return `You may not list ${what}.`;
  return `Could not load ${what}: ${getErrorMessage(error)}`;
}

function ClientsTable({
  kafka,
  namespace,
}: {
  kafka: Kafka;
  /** Read only this namespace. Leave out to read all the user may list. */
  namespace?: string;
}) {
  const { lists, errors, loading } = useClientLists(kafka, namespace);
  const clients = loading ? null : kafkaClients(kafka, lists);
  const messages = errors
    .map((error, i) => listErrorMessage(KINDS[i], error))
    .filter((message): message is string => message !== null);

  return (
    <SectionBox title="Clients">
      {namespace !== undefined && (
        <Alert severity="info" sx={{ mb: 1 }}>
          Only clients in namespace {namespace}: you may not list them in every namespace.
        </Alert>
      )}
      {messages.map(message => (
        <Alert key={message} severity="warning" sx={{ mb: 1 }}>
          {message}
        </Alert>
      ))}
      <SimpleTable
        columns={[
          {
            label: 'Name',
            getter: (c: Client) => <Link kubeObject={c.resource}>{c.resource.metadata.name}</Link>,
          },
          { label: 'Namespace', getter: (c: Client) => c.resource.metadata.namespace ?? '-' },
          { label: 'Kind', getter: (c: Client) => c.kind },
          { label: 'Direction', getter: (c: Client) => formatDirection(c.direction) },
          { label: 'Details', getter: (c: Client) => c.detail },
          {
            label: 'Status',
            getter: (c: Client) => (
              <ReadyChip status={c.resource.readyStatus} paused={c.resource.reconciliationPaused} />
            ),
          },
        ]}
        data={clients}
        emptyMessage="No Connect cluster, MirrorMaker 2 or Bridge uses this Kafka cluster."
      />
    </SectionBox>
  );
}

/**
 * Connect clusters, MirrorMaker 2 and Bridges that use this Kafka cluster,
 * found by their bootstrap servers, and whether each reads from it, writes
 * to it, or both. They can run in any namespace, so they
 * are read in every namespace the user may list. When that is refused, they
 * are read in the Kafka cluster's own namespace instead.
 */
export function ClientsSection({ kafka }: { kafka: Kafka }) {
  const { errors } = useClientLists(kafka);
  if (errors.some(error => error?.status === 403)) {
    return <ClientsTable kafka={kafka} namespace={kafka.metadata.namespace ?? ''} />;
  }
  return <ClientsTable kafka={kafka} />;
}
