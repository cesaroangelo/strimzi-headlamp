import React from 'react';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaBridge } from '../resources/kafkaBridge';
import { bridgeDirection, formatDirection } from '../utils/kafkaClients';
import { readyChipProps } from '../utils/readyChip';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { ReadyChip } from './ReadyChip';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { KafkaClusterLink } from './KafkaClusterLink';

/** List of KafkaBridge resources. Read-only, like Connect clusters. */
export function KafkaBridgeList() {
  const { ready, installed } = useStrimziInstalled();

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const columns: (ColumnType | ResourceTableColumn<KafkaBridge>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: KafkaBridge) => item.replicas,
    },
    {
      id: 'kafka-cluster',
      label: 'Kafka cluster',
      getValue: (item: KafkaBridge) => item.bootstrapServers || '-',
      render: (item: KafkaBridge) => (
        <KafkaClusterLink
          client={item}
          servers={item.bootstrapServers}
          fallback={item.bootstrapServers || '-'}
        />
      ),
    },
    {
      id: 'direction',
      label: 'Direction',
      getValue: (item: KafkaBridge) => formatDirection(bridgeDirection(item).direction),
    },
    {
      id: 'url',
      label: 'URL',
      getValue: (item: KafkaBridge) => item.url || '-',
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaBridge) =>
        readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: KafkaBridge) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    'age',
  ];

  return <ResourceListView title="Kafka Bridges" resourceClass={KafkaBridge} columns={columns} />;
}
