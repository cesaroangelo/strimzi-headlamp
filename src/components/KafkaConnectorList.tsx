import React from 'react';
import { Button, Chip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaConnector } from '../resources/kafkaConnector';
import type { KafkaConnectorState } from '../resources/kafkaConnector';
import { connectorTypeName } from '../utils/connectorActions';
import { getErrorMessage } from '../utils/errors';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { ConfirmDialog } from './ConfirmDialog';
import { readyChipProps } from '../utils/readyChip';
import { ReadyChip } from './ReadyChip';
import { Toast, ToastMessage } from './Toast';
import { RestartButton } from './connectors/RestartButton';
import { RuntimeStateChip } from './connectors/TasksSection';
import { actionsCellValue, RowActions } from './RowActions';
import { Authorized } from './Authorized';

const STATE_CHIP_COLORS: Record<KafkaConnectorState, 'success' | 'warning' | 'default'> = {
  running: 'success',
  paused: 'warning',
  stopped: 'default',
};

/**
 * List view for `KafkaConnector` resources.
 *
 * Shows the desired state from the spec (the user-controlled column) and
 * the runtime state from `status.connectorStatus.connector.state` (what
 * Kafka Connect is actually doing). Pause / Resume actions are
 * single-field PATCHes against `spec.state` so they remain safe even on
 * connectors authored as YAML elsewhere. The patch goes through the
 * connector object, which knows the cluster it came from.
 */
export function KafkaConnectorList() {
  const theme = useTheme();
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [pendingState, setPendingState] = React.useState<{
    connector: KafkaConnector;
    targetState: KafkaConnectorState;
  } | null>(null);

  const patchState = async (connector: KafkaConnector, targetState: KafkaConnectorState) => {
    try {
      await connector.patch({ spec: { state: targetState } });
      setToast({
        message: `Connector "${connector.metadata.name}" set to ${targetState}`,
        type: 'success',
      });
    } catch (err: unknown) {
      setToast({
        message: getErrorMessage(err) || `Failed to set connector to ${targetState}`,
        type: 'error',
      });
    }
  };

  const confirmStateChange = async () => {
    if (!pendingState) return;
    const { connector, targetState } = pendingState;
    setPendingState(null);
    await patchState(connector, targetState);
  };

  const stateChip = (state: KafkaConnectorState) => (
    <Chip
      label={state}
      variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
      size="small"
      color={STATE_CHIP_COLORS[state]}
      sx={{ borderRadius: '4px', textTransform: 'capitalize' }}
    />
  );

  const columns: (ColumnType | ResourceTableColumn<KafkaConnector>)[] = [
    'name',
    'namespace',
    'cluster',
    {
      id: 'connect-cluster',
      label: 'Connect cluster',
      getValue: (item: KafkaConnector) => item.connectClusterName || '-',
    },
    {
      id: 'type',
      label: 'Type',
      // A source connector writes to Kafka, a sink connector reads from it.
      getValue: (item: KafkaConnector) => connectorTypeName(item.connectorType),
    },
    {
      id: 'class',
      label: 'Class',
      getValue: (item: KafkaConnector) => item.connectorClass,
    },
    {
      id: 'tasks',
      label: 'Tasks max',
      getValue: (item: KafkaConnector) => item.tasksMax ?? '-',
    },
    {
      id: 'desired',
      label: 'Desired state',
      getValue: (item: KafkaConnector) => item.desiredState,
      render: (item: KafkaConnector) => stateChip(item.desiredState),
    },
    {
      id: 'runtime',
      label: 'Runtime state',
      getValue: (item: KafkaConnector) =>
        `${item.runtimeState ?? '-'}${item.failedTaskCount > 0 ? ` ${item.failedTaskCount} failed` : ''}`,
      render: (item: KafkaConnector) => (
        <>
          <RuntimeStateChip state={item.runtimeState} />
          {item.failedTaskCount > 0 && (
            <Chip
              label={`${item.failedTaskCount} failed`}
              size="small"
              color="error"
              variant="outlined"
              sx={{ borderRadius: '4px', ml: 0.5 }}
            />
          )}
        </>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaConnector) =>
        readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: KafkaConnector) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      gridTemplate: 'min-content',
      getValue: actionsCellValue,
      disableFiltering: true,
      render: (item: KafkaConnector) => {
        const desired = item.desiredState;
        const targetState: KafkaConnectorState = desired === 'running' ? 'paused' : 'running';
        const label = desired === 'running' ? 'Pause' : desired === 'paused' ? 'Resume' : 'Start';
        return (
          <RowActions>
            <Authorized item={item} authVerb="patch">
              <Button
                size="small"
                variant="contained"
                color={targetState === 'paused' ? 'warning' : 'primary'}
                sx={{ marginRight: 1 }}
                onClick={() => setPendingState({ connector: item, targetState })}
              >
                {label}
              </Button>
            </Authorized>
            <RestartButton connector={item} onDone={setToast} />
          </RowActions>
        );
      },
    },
    'age',
  ];

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  return (
    <>
      <ResourceListView title="Kafka Connectors" resourceClass={KafkaConnector} columns={columns} />
      <ConfirmDialog
        open={pendingState !== null}
        title="Change connector state"
        confirmLabel="Confirm"
        confirmColor={pendingState?.targetState === 'paused' ? 'warning' : 'primary'}
        onConfirm={confirmStateChange}
        onCancel={() => setPendingState(null)}
      >
        Set connector <strong>{pendingState?.connector.metadata.name}</strong> to{' '}
        <strong>{pendingState?.targetState}</strong>?
      </ConfirmDialog>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
