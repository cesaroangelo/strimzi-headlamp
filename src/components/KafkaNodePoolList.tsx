import React from 'react';
import { Button } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaNodePool } from '../resources/kafkaNodePool';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { Toast, ToastMessage } from './Toast';
import { ScaleDialog } from './nodepools/ScaleDialog';
import { actionsCellValue, RowActions } from './RowActions';
import { Authorized } from './Authorized';

/**
 * List of KafkaNodePool resources: the groups of Kafka nodes that share
 * roles and configuration. A pool can be scaled from its row.
 */
export function KafkaNodePoolList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [scaling, setScaling] = React.useState<KafkaNodePool | null>(null);

  const columns: (ColumnType | ResourceTableColumn<KafkaNodePool>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'kafka-cluster',
      label: 'Kafka cluster',
      getValue: (item: KafkaNodePool) => item.kafkaClusterName || '-',
    },
    {
      id: 'roles',
      label: 'Roles',
      getValue: (item: KafkaNodePool) => item.roles.join(', ') || '-',
    },
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: KafkaNodePool) => item.replicas,
    },
    {
      id: 'storage',
      label: 'Storage',
      getValue: (item: KafkaNodePool) => item.storageDisplay,
    },
    {
      id: 'node-ids',
      label: 'Node IDs',
      getValue: (item: KafkaNodePool) => item.nodeIds.join(', ') || '-',
    },
    {
      id: 'actions',
      label: 'Actions',
      gridTemplate: 'min-content',
      getValue: actionsCellValue,
      disableFiltering: true,
      render: (item: KafkaNodePool) => (
        <RowActions>
          <Authorized item={item} authVerb="patch">
            <Button
              size="small"
              variant="contained"
              color="primary"
              onClick={() => setScaling(item)}
            >
              Scale
            </Button>
          </Authorized>
        </RowActions>
      ),
    },
    'age',
  ];

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  return (
    <>
      <ResourceListView title="Kafka Node Pools" resourceClass={KafkaNodePool} columns={columns} />
      <ScaleDialog pool={scaling} onClose={() => setScaling(null)} onDone={setToast} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
