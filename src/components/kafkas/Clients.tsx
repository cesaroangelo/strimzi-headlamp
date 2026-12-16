import React from 'react';
import { Alert } from '@mui/material';
import { Link, SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { Kafka } from '../../resources/kafka';
import { KafkaBridge } from '../../resources/kafkaBridge';
import { KafkaConnect } from '../../resources/kafkaConnect';
import { KafkaMirrorMaker2 } from '../../resources/kafkaMirrorMaker2';
import { getErrorMessage } from '../../utils/errors';
import { kafkaClients, type KafkaClient } from '../../utils/kafkaClients';
import { ReadyChip } from '../ReadyChip';

type Client = KafkaClient<KafkaConnect | KafkaMirrorMaker2 | KafkaBridge>;
type ListError = { status?: number; message?: string } | null;

const KINDS = ['Connect clusters', 'MirrorMaker 2', 'Bridges'];

/** The three kinds of client, in every namespace the user may list, or in one. */
function useClientLists(kafka: Kafka, namespace?: string) {
  const query = { cluster: kafka.cluster, namespace };
  const [connects, connectsError] = KafkaConnect.useList(query);
  const [mirrorMakers, mirrorMakersError] = KafkaMirrorMaker2.useList(query);
  const [bridges, bridgesError] = KafkaBridge.useList(query);
  const errors: ListError[] = [connectsError, mirrorMakersError, bridgesError];
  const loading = [connects, mirrorMakers, bridges].some((list, i) => !list && !errors[i]);
  return { lists: { connects, mirrorMakers, bridges }, errors, loading };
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
          { label: 'Uses this cluster as', getter: (c: Client) => c.usesAs },
          {
            label: 'Status',
            getter: (c: Client) => <ReadyChip status={c.resource.readyStatus} />,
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
 * found by their bootstrap servers. They can run in any namespace, so they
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
