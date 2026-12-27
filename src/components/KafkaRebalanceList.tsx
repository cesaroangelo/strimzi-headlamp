import React from 'react';
import { Button } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka, KafkaRebalance } from '../resources';
import { knownClusters, pickKafkaTarget } from '../utils/clusters';
import { getErrorMessage } from '../utils/errors';
import { buildRebalanceResource, emptyRebalanceForm, stateChip } from '../utils/rebalance';
import { createResource } from '../utils/strimziApi';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { ConfirmDialog } from './ConfirmDialog';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { Toast, ToastMessage } from './Toast';
import { RebalanceActions } from './rebalances/RebalanceActions';
import { RebalanceFormModal } from './rebalances/RebalanceFormModal';
import { StateChip } from './rebalances/StateChip';
import { actionsCellValue, RowActions } from './RowActions';
import { Authorized, useCreatableTargets } from './Authorized';

/**
 * List of KafkaRebalance resources: create one, approve or refresh its
 * proposal, stop it, delete it.
 */
export function KafkaRebalanceList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const { items, error } = Kafka.useList({});
  const kafkaClusters = knownClusters(items, error);
  // Only a cluster that runs Cruise Control can be rebalanced.
  const withCruiseControl = React.useMemo(
    () => kafkaClusters?.filter(kafka => kafka.hasCruiseControl) ?? null,
    [kafkaClusters]
  );
  const creatable = useCreatableTargets(KafkaRebalance, withCruiseControl);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [formData, setFormData] = React.useState(emptyRebalanceForm);
  const [creating, setCreating] = React.useState(false);
  const [deleting, setDeleting] = React.useState<KafkaRebalance | null>(null);

  const openCreateDialog = () => {
    setFormData(emptyRebalanceForm(pickKafkaTarget(creatable.targets)));
    setFormOpen(true);
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      await createResource(KafkaRebalance, buildRebalanceResource(formData), formData.k8sCluster);
      setFormOpen(false);
      setToast({ message: `Rebalance "${formData.name}" created`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    const rebalance = deleting;
    if (!rebalance) return;
    setDeleting(null);
    try {
      await rebalance.delete();
      setToast({ message: `Rebalance "${rebalance.metadata.name}" deleted`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    }
  };

  const columns: (ColumnType | ResourceTableColumn<KafkaRebalance>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'kafka-cluster',
      label: 'Kafka cluster',
      getValue: (item: KafkaRebalance) => item.kafkaClusterName || '-',
    },
    { id: 'mode', label: 'Mode', getValue: (item: KafkaRebalance) => item.mode },
    {
      id: 'brokers',
      label: 'Brokers',
      getValue: (item: KafkaRebalance) => item.brokers.join(', ') || '-',
    },
    {
      id: 'state',
      label: 'State',
      getValue: (item: KafkaRebalance) => stateChip(item.state, item.isTemplate).label,
      render: (item: KafkaRebalance) => <StateChip state={item.state} template={item.isTemplate} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      gridTemplate: 'min-content',
      getValue: actionsCellValue,
      disableFiltering: true,
      render: (item: KafkaRebalance) => (
        <RowActions>
          <RebalanceActions rebalance={item} onDone={setToast} />
          <Authorized item={item} authVerb="delete">
            <Button
              size="small"
              variant="contained"
              color="error"
              onClick={() => setDeleting(item)}
            >
              Delete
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
      <ResourceListView
        title="Kafka Rebalances"
        resourceClass={KafkaRebalance}
        columns={columns}
        headerProps={{
          titleSideActions: creatable.canCreate
            ? [
                <Button
                  key="create"
                  variant="contained"
                  color="primary"
                  size="medium"
                  onClick={openCreateDialog}
                >
                  + Create Rebalance
                </Button>,
              ]
            : [],
        }}
      />
      <RebalanceFormModal
        open={formOpen}
        loading={creating}
        formData={formData}
        onChange={setFormData}
        kafkaClusters={creatable.targets}
        onCancel={() => setFormOpen(false)}
        onSubmit={handleCreate}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete rebalance"
        confirmLabel="Delete"
        confirmColor="error"
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      >
        Delete rebalance <strong>{deleting?.metadata.name}</strong>? A rebalance in progress keeps
        running: stop it first to end it.
      </ConfirmDialog>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
