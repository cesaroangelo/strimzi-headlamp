import React from 'react';
import { Button, Chip } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  AuthVisible,
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka, KafkaUser } from '../resources';
import { getErrorMessage } from '../utils/errors';
import { pickKafkaTarget } from '../utils/clusters';
import { createResource } from '../utils/strimziApi';
import { buildUserResource, emptyUserForm, type UserFormData } from '../utils/userForm';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { ConfirmDialog } from './ConfirmDialog';
import { ReadyChip } from './ReadyChip';
import { readyChipProps } from '../utils/readyChip';
import { Toast, ToastMessage } from './Toast';
import { KafkaUserCreateFormModal } from './KafkaUserCreateFormModal';
import { UserCredentialsDialog, type CredentialsTarget } from './UserCredentialsDialog';

/**
 * List of KafkaUser resources, with create, delete and a view of the
 * credentials the User Operator generated.
 *
 * Delete and the credentials view go through the user object, which knows
 * the cluster it came from.
 */
export function KafkaUserList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const { items } = Kafka.useList({});
  // `items` is null while loading. Memoise the fallback so it keeps a stable
  // identity between renders.
  const kafkaClusters = React.useMemo(() => items ?? [], [items]);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [formData, setFormData] = React.useState<UserFormData>(emptyUserForm);
  const [deletingUser, setDeletingUser] = React.useState<KafkaUser | null>(null);
  const [credentialsTarget, setCredentialsTarget] = React.useState<CredentialsTarget | null>(null);
  const [loading, setLoading] = React.useState(false);

  const openCreateDialog = () => {
    setFormData(emptyUserForm(pickKafkaTarget(kafkaClusters)));
    setFormOpen(true);
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      await createResource(KafkaUser, buildUserResource(formData), formData.k8sCluster);
      setFormOpen(false);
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
      getValue: (item: KafkaUser) => readyChipProps(item.readyStatus).label,
      render: (item: KafkaUser) => <ReadyChip status={item.readyStatus} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      getValue: () => '',
      render: (item: KafkaUser) => (
        <>
          {item.hasCredentialsSecret && (
            <AuthVisible
              item={K8s.ResourceClasses.Secret}
              authVerb="get"
              namespace={item.metadata.namespace}
            >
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
            </AuthVisible>
          )}
          <AuthVisible item={item} authVerb="delete">
            <Button
              size="small"
              variant="contained"
              color="error"
              onClick={() => setDeletingUser(item)}
            >
              Delete
            </Button>
          </AuthVisible>
        </>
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
          titleSideActions: [
            <Button
              key="create"
              variant="contained"
              color="primary"
              size="medium"
              onClick={openCreateDialog}
            >
              + Create User
            </Button>,
          ],
        }}
      />
      <KafkaUserCreateFormModal
        open={formOpen}
        loading={loading}
        formData={formData}
        onChange={setFormData}
        kafkaClusters={kafkaClusters}
        onCancel={() => setFormOpen(false)}
        onSubmit={handleCreate}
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
