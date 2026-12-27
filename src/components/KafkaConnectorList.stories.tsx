import React from 'react';
import { Box, Button } from '@mui/material';
import {
  DateLabel,
  SectionHeader,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Meta, StoryObj } from '@storybook/react';
import type { KafkaConnectorInterface, KafkaConnectorState } from '../resources/kafkaConnector';
import { getConnectorDesiredState } from '../utils/resourceHelpers';
import { DesiredStateChip, RuntimeStateChip } from './connectors/StateChips';
import { ReadyChip } from './ReadyChip';
import { mockKafkaConnectors } from '../storybookMocks/strimziMocks';

interface PureKafkaConnectorListProps {
  items: KafkaConnectorInterface[];
  onTogglePause?: (c: KafkaConnectorInterface, target: KafkaConnectorState) => void;
}

/**
 * Storybook-only presentation component for KafkaConnector list rows.
 * Mirrors the production list's pause/resume action so reviewers can
 * exercise the desired-vs-runtime state UX without a cluster.
 */
export function PureKafkaConnectorList({ items, onTogglePause }: PureKafkaConnectorListProps) {
  const action = (c: KafkaConnectorInterface) => {
    const desired = getConnectorDesiredState(c);
    if (desired === 'paused') {
      return (
        <Button
          size="small"
          variant="contained"
          color="primary"
          onClick={() => onTogglePause?.(c, 'running')}
        >
          Resume
        </Button>
      );
    }
    if (desired === 'running') {
      return (
        <Button
          size="small"
          variant="contained"
          color="warning"
          onClick={() => onTogglePause?.(c, 'paused')}
        >
          Pause
        </Button>
      );
    }
    return (
      <Button
        size="small"
        variant="contained"
        color="primary"
        onClick={() => onTogglePause?.(c, 'running')}
      >
        Start
      </Button>
    );
  };

  return (
    <Box>
      <SectionHeader title="Kafka Connectors" />
      <SimpleTable
        columns={[
          { label: 'Name', getter: row => row.metadata.name },
          { label: 'Namespace', getter: row => row.metadata.namespace },
          {
            label: 'Connect cluster',
            getter: row => row.metadata.labels?.['strimzi.io/cluster'] ?? '-',
          },
          { label: 'Class', getter: row => row.spec?.class ?? '-' },
          { label: 'Tasks max', getter: row => row.spec?.tasksMax ?? '-' },
          {
            label: 'Desired state',
            getter: row => <DesiredStateChip state={getConnectorDesiredState(row)} />,
          },
          {
            label: 'Runtime state',
            getter: row => (
              <RuntimeStateChip state={row.status?.connectorStatus?.connector?.state} />
            ),
          },
          {
            label: 'Status',
            getter: (row: KafkaConnectorInterface) => <ReadyChip resource={row} />,
          },
          { label: 'Actions', getter: action },
          {
            label: 'Age',
            getter: row => <DateLabel date={row.metadata.creationTimestamp} format="mini" />,
          },
        ]}
        data={items}
        emptyMessage="No Kafka Connectors found"
      />
    </Box>
  );
}

const meta: Meta<typeof PureKafkaConnectorList> = {
  title: 'strimzi/KafkaConnectorList',
  component: PureKafkaConnectorList,
  argTypes: {
    onTogglePause: { action: 'togglePause' },
  },
};
export default meta;

type Story = StoryObj<typeof PureKafkaConnectorList>;

export const Default: Story = {
  args: { items: mockKafkaConnectors },
};

export const Empty: Story = {
  args: { items: [] },
};

export const RunningOnly: Story = {
  args: { items: mockKafkaConnectors.filter(c => c.spec?.state !== 'paused') },
};

export const PausedOnly: Story = {
  args: { items: mockKafkaConnectors.filter(c => c.spec?.state === 'paused') },
};
