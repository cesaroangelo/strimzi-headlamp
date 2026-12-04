import React from 'react';
import { Button } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka } from '../resources/kafka';
import { KafkaTopologyModal } from './KafkaTopologyModal';
import { useNodePoolIndex } from '../hooks/useNodePoolIndex';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { ReadyChip } from './ReadyChip';
import { readyChipProps } from '../utils/readyChip';

/**
 * Replicas of one cluster, summed over its node pools. It reads the node pools
 * itself, so it updates when they arrive: the table keeps the cell values it
 * computed on its first render, before the node pools had loaded.
 */
function KafkaReplicasCell({ kafka }: { kafka: Kafka }) {
  const nodePoolsOf = useNodePoolIndex();
  return <>{kafka.replicasDisplay(nodePoolsOf(kafka))}</>;
}

export function KafkaList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const nodePoolsOf = useNodePoolIndex();
  const [selectedKafka, setSelectedKafka] = React.useState<Kafka | null>(null);

  const columns: (ColumnType | ResourceTableColumn<Kafka>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'mode',
      label: 'Mode',
      getValue: (item: Kafka) => item.clusterMode,
    },
    {
      id: 'version',
      label: 'Version',
      getValue: (item: Kafka) => item.kafkaVersion,
    },
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: Kafka) => item.replicasDisplay(nodePoolsOf(item)),
      render: (item: Kafka) => <KafkaReplicasCell kafka={item} />,
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: Kafka) => readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: Kafka) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    {
      id: 'topology',
      label: 'Topology',
      getValue: () => '',
      render: (item: Kafka) => (
        <Button size="small" variant="outlined" onClick={() => setSelectedKafka(item)}>
          View
        </Button>
      ),
    },
    'age',
  ];

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  return (
    <>
      <ResourceListView title="Kafka Clusters" resourceClass={Kafka} columns={columns} />
      <KafkaTopologyModal kafka={selectedKafka} onClose={() => setSelectedKafka(null)} />
    </>
  );
}
