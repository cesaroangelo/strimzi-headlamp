import React from 'react';
import { Box, Tooltip } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaConnect } from '../resources/kafkaConnect';
import { KafkaConnector } from '../resources/kafkaConnector';
import { connectorTypeName, simpleClassName } from '../utils/connectorActions';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { actionsColumn, FIT_CONTENT, statusColumn } from './columns';
import { RestartButton } from './connectors/RestartButton';
import { StateButton } from './connectors/StateButton';
import { DesiredStateChip, FailedChip, RuntimeStateChip } from './connectors/StateChips';
import { ResourceNameLink } from './ResourceNameLink';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { Toast, ToastMessage } from './Toast';

/**
 * List of KafkaConnector resources: the state Kafka Connect reports, and
 * pause, resume and restart. The state the spec asks for and the most tasks
 * are hidden at first, as the table is wide: the button already tells the
 * first, and the user can show both from the table's column menu.
 */
export function KafkaConnectorList() {
  const { ready, installed } = useStrimziInstalled();

  // All hooks must be called before any early return (Rules of Hooks).
  const [toast, setToast] = React.useState<ToastMessage | null>(null);

  const columns: (ColumnType | ResourceTableColumn<KafkaConnector>)[] = [
    'name',
    'namespace',
    'cluster',
    statusColumn(),
    {
      id: 'desired',
      label: 'Desired state',
      show: false,
      gridTemplate: FIT_CONTENT,
      getValue: (item: KafkaConnector) => item.desiredState,
      render: (item: KafkaConnector) => <DesiredStateChip state={item.desiredState} />,
    },
    {
      id: 'runtime',
      label: 'Runtime state',
      gridTemplate: FIT_CONTENT,
      getValue: (item: KafkaConnector) =>
        `${item.runtimeState ?? '-'}${item.failedTaskCount > 0 ? ` ${item.failedTaskCount} failed` : ''}`,
      render: (item: KafkaConnector) => (
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <RuntimeStateChip state={item.runtimeState} />
          <FailedChip count={item.failedTaskCount} />
        </Box>
      ),
    },
    {
      id: 'connect-cluster',
      label: 'Connect cluster',
      getValue: (item: KafkaConnector) => item.connectClusterName || '-',
      render: (item: KafkaConnector) => (
        <ResourceNameLink to={KafkaConnect} name={item.connectClusterName} from={item} />
      ),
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
      render: (item: KafkaConnector) => (
        <Tooltip title={item.connectorClass} describeChild>
          <span>{simpleClassName(item.connectorClass) || '-'}</span>
        </Tooltip>
      ),
    },
    {
      id: 'tasks',
      label: 'Tasks max',
      show: false,
      getValue: (item: KafkaConnector) => item.tasksMax ?? '-',
    },
    actionsColumn((item: KafkaConnector) => (
      <>
        <StateButton connector={item} onDone={setToast} />
        <RestartButton connector={item} onDone={setToast} />
      </>
    )),
    'age',
  ];

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  return (
    <>
      <ResourceListView
        id="strimzi-connectors"
        title="Kafka Connectors"
        resourceClass={KafkaConnector}
        columns={columns}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
