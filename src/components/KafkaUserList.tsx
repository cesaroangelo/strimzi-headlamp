import React from 'react';
import { Button, Chip } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka, KafkaUser } from '../resources';
import { getErrorMessage } from '../utils/errors';
import { knownClusters, pickKafkaTarget } from '../utils/clusters';
import { createResource } from '../utils/strimziApi';
import {
  buildUserPatch,
  buildUserResource,
  emptyUserForm,
  userToForm,
  type UserFormData,
} from '../utils/userForm';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { ConfirmDialog } from './ConfirmDialog';
import { ReadyChip } from './ReadyChip';
import { readyChipProps } from '../utils/readyChip';
import { Toast, ToastMessage } from './Toast';
import { KafkaUserFormModal } from './KafkaUserFormModal';
import { UserCredentialsDialog, type CredentialsTarget } from './UserCredentialsDialog';
import { actionsCellValue, RowActions } from './RowActions';
import { Authorized, useCreatableTargets } from './Authorized';

type SecretJson = ConstructorParameters<typeof K8s.ResourceClasses.Secret>[0];

/**
 * The user's Secret, to check that the viewer may read it. The check runs on
 * the user's own cluster and names the Secret: checking the Secret class would
 * ask the first cluster in view, which may not be the user's.
 */
function credentialsSecret(user: KafkaUser) {
  const json = {
    kind: 'Secret',
    apiVersion: 'v1',
    metadata: { name: user.secretName, namespace: user.metadata.namespace },
  } as SecretJson;
  return new K8s.ResourceClasses.Secret(json, user.cluster);
}

/**
 * List of KafkaUser resources, with create, edit, delete and a view of the
 * credentials the User Operator generated.
 *
 * Edit, delete and the credentials view go through the user object, which
 * knows the cluster it came from.
 */
export function KafkaUserList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const { items, error } = Kafka.useList({});
  // `items` is null while loading. Memoise the fallback so it keeps a stable
  // identity between renders.
  const kafkaClusters = React.useMemo(() => items ?? [], [items]);
  const creatable = useCreatableTargets(KafkaUser, knownClusters(items, error));
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [formData, setFormData] = React.useState<UserFormData>(emptyUserForm);
  const [editingUser, setEditingUser] = React.useState<KafkaUser | null>(null);
  const [deletingUser, setDeletingUser] = React.useState<KafkaUser | null>(null);
  const [credentialsTarget, setCredentialsTarget] = React.useState<CredentialsTarget | null>(null);
  const [loading, setLoading] = React.useState(false);

  const closeForm = () => {
    setFormOpen(false);
    setEditingUser(null);
  };

  const openCreateDialog = () => {
    setEditingUser(null);
    setFormData(emptyUserForm(pickKafkaTarget(creatable.targets)));
    setFormOpen(true);
  };

  const openEditDialog = (user: KafkaUser) => {
    setEditingUser(user);
    setFormData(userToForm(user.jsonData, user.cluster));
    setFormOpen(true);
  };

  const handleEdit = async () => {
    if (!editingUser) return;
    const name = editingUser.metadata.name;
    const patch = buildUserPatch(editingUser.jsonData, formData);
    if (!patch) {
      closeForm();
      setToast({ message: `User "${name}" has no changes`, type: 'info' });
      return;
    }
    setLoading(true);
    try {
      await editingUser.patch(patch);
      closeForm();
      setToast({ message: `User "${name}" updated`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      await createResource(KafkaUser, buildUserResource(formData), formData.k8sCluster);
      closeForm();
      setToast({ message: `User "${formData.name}" created`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    const user = deletingUser;
    if (!user) return;
    setDeletingUser(null);
    try {
      await user.delete();
      setToast({ message: `User "${user.metadata.name}" deleted`, type: 'success' });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), type: 'error' });
    }
  };

  const columns: (ColumnType | ResourceTableColumn<KafkaUser>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'kafka-cluster',
      label: 'Kafka cluster',
      getValue: (item: KafkaUser) => item.kafkaClusterName || '-',
    },
    {
      id: 'authentication',
      label: 'Authentication',
      getValue: (item: KafkaUser) => item.authenticationType || 'None',
      render: (item: KafkaUser) => (
        <Chip label={item.authenticationType || 'None'} size="small" variant="outlined" />
      ),
    },
    {
      id: 'authorization',
      label: 'Authorization',
      getValue: (item: KafkaUser) => item.authorizationType,
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaUser) =>
        readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: KafkaUser) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      gridTemplate: 'min-content',
      getValue: actionsCellValue,
      disableFiltering: true,
      render: (item: KafkaUser) => (
        <RowActions>
          {item.hasCredentialsSecret && (
            <Authorized item={credentialsSecret(item)} authVerb="get">
              <Button
                size="small"
                variant="contained"
                color="warning"
                sx={{ marginRight: 1 }}
                onClick={() =>
                  setCredentialsTarget({
                    name: item.metadata.name,
                    namespace: item.metadata.namespace ?? '',
                    cluster: item.cluster,
                    secretName: item.secretName,
                    authenticationType: item.authenticationType,
                  })
                }
              >
                View Secret
              </Button>
            </Authorized>
          )}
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
              onClick={() => setDeletingUser(item)}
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
        title="Kafka Users"
        resourceClass={KafkaUser}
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
                  + Create User
                </Button>,
              ]
            : [],
        }}
      />
      <KafkaUserFormModal
        open={formOpen}
        original={editingUser?.jsonData}
        loading={loading}
        formData={formData}
        onChange={setFormData}
        kafkaClusters={editingUser ? kafkaClusters : creatable.targets}
        onCancel={closeForm}
        onSubmit={editingUser ? handleEdit : handleCreate}
      />
      <UserCredentialsDialog
        target={credentialsTarget}
        onClose={() => setCredentialsTarget(null)}
      />
      <ConfirmDialog
        open={deletingUser !== null}
        title="Delete user"
        confirmLabel="Delete"
        confirmColor="error"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingUser(null)}
      >
        Delete user <strong>{deletingUser?.metadata.name}</strong>? Applications that use its
        credentials lose access. This cannot be undone.
      </ConfirmDialog>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
