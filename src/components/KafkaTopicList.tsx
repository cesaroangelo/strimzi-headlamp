import React from 'react';
import { Button } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka, KafkaTopic } from '../resources';
import { getErrorMessage } from '../utils/errors';
import { knownClusters, pickKafkaTarget } from '../utils/clusters';
import { createResource } from '../utils/strimziApi';
import {
  buildTopicPatch,
  buildTopicResource,
  emptyTopicForm,
  topicToForm,
  type TopicFormData,
} from '../utils/topicForm';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { ConfirmDialog } from './ConfirmDialog';
import { ReadyChip } from './ReadyChip';
import { readyChipProps } from '../utils/readyChip';
import { Toast, ToastMessage } from './Toast';
import { TopicFormModal } from './TopicFormModal';
import { actionsCellValue, RowActions } from './RowActions';
import { Authorized, useCreatableTargets } from './Authorized';

/**
 * List of KafkaTopic resources, with create, edit and delete.
 *
 * Edit and delete go through the topic object, which knows the cluster it
 * came from. With several clusters in view, the same topic name can exist on
 * more than one of them.
 */
export function KafkaTopicList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const { items, error } = Kafka.useList({});
  // `items` is null while loading. Memoise the fallback so it keeps a stable
  // identity between renders.
  const kafkaClusters = React.useMemo(() => items ?? [], [items]);
  const creatable = useCreatableTargets(KafkaTopic, knownClusters(items, error));
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTopic, setEditingTopic] = React.useState<KafkaTopic | null>(null);
  const [deletingTopic, setDeletingTopic] = React.useState<KafkaTopic | null>(null);
  const [formData, setFormData] = React.useState<TopicFormData>(emptyTopicForm);
  const [loading, setLoading] = React.useState(false);

  const closeForm = () => {
    setFormOpen(false);
    setEditingTopic(null);
  };

  const openCreateDialog = () => {
    setEditingTopic(null);
    setFormData(emptyTopicForm(pickKafkaTarget(creatable.targets)));
    setFormOpen(true);
  };

  const openEditDialog = (topic: KafkaTopic) => {
    setEditingTopic(topic);
    setFormData(topicToForm(topic.jsonData, topic.cluster));
    setFormOpen(true);
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      await createResource(KafkaTopic, buildTopicResource(formData), formData.k8sCluster);
      closeForm();
      setToast({ message: `Topic "${formData.name}" created`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async () => {
    if (!editingTopic) return;
    const name = editingTopic.metadata.name;
    const patch = buildTopicPatch(editingTopic.jsonData, formData);
    if (!patch) {
      closeForm();
      setToast({ message: `Topic "${name}" has no changes`, type: 'info' });
      return;
    }
    setLoading(true);
    try {
      await editingTopic.patch(patch);
      closeForm();
      setToast({ message: `Topic "${name}" updated`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    const topic = deletingTopic;
    if (!topic) return;
    setDeletingTopic(null);
    try {
      await topic.delete();
      setToast({ message: `Topic "${topic.metadata.name}" deleted`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    }
  };

  const columns: (ColumnType | ResourceTableColumn<KafkaTopic>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'kafka-cluster',
      label: 'Kafka cluster',
      getValue: (item: KafkaTopic) => item.kafkaClusterName || '-',
    },
    {
      id: 'partitions',
      label: 'Partitions',
      getValue: (item: KafkaTopic) => item.partitions ?? '-',
    },
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: KafkaTopic) => item.replicas ?? '-',
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaTopic) =>
        readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: KafkaTopic) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      gridTemplate: 'min-content',
      getValue: actionsCellValue,
      disableFiltering: true,
      render: (item: KafkaTopic) => (
        <RowActions>
          <Authorized item={item} authVerb="patch">
            <Button
              size="small"
              variant="contained"
              color="primary"
              sx={{ marginRight: 1 }}
              onClick={() => openEditDialog(item)}
            >
              Edit
            </Button>
          </Authorized>
          <Authorized item={item} authVerb="delete">
            <Button
              size="small"
              variant="contained"
              color="error"
              onClick={() => setDeletingTopic(item)}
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
        title="Kafka Topics"
        resourceClass={KafkaTopic}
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
                  + Create Topic
                </Button>,
              ]
            : [],
        }}
      />
      <TopicFormModal
        open={formOpen}
        original={editingTopic?.jsonData}
        loading={loading}
        formData={formData}
        onChange={setFormData}
        kafkaClusters={editingTopic ? kafkaClusters : creatable.targets}
        onCancel={closeForm}
        onSubmit={editingTopic ? handleEdit : handleCreate}
      />
      <ConfirmDialog
        open={deletingTopic !== null}
        title="Delete topic"
        confirmLabel="Delete"
        confirmColor="error"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingTopic(null)}
      >
        Delete topic <strong>{deletingTopic?.metadata.name}</strong>?{' '}
        {deletingTopic?.managed === false
          ? 'The operator does not manage it, so the topic stays in Kafka.'
          : 'This also deletes the topic and its messages in Kafka, and cannot be undone.'}
      </ConfirmDialog>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
