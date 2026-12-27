/**
 * Static previews of detail-page sections (no DetailsGrid / cluster API).
 * Full detail views with live data: run Headlamp with the Strimzi plugin.
 */
import React from 'react';
import { Box, Typography } from '@mui/material';
import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Meta, StoryObj } from '@storybook/react';
import { mockKafkaClusters, mockKafkaTopics, mockKafkaUsers } from '../storybookMocks/strimziMocks';
import {
  formatKafkaNodes,
  getClusterMode,
  getKafkaVersion,
  summariseKafkaNodes,
} from '../utils/resourceHelpers';
import { ReadyStatus } from './ReadyChip';

function KafkaClusterDetailPreview() {
  const item = mockKafkaClusters[0];
  return (
    <Box sx={{ p: 2, maxWidth: 720 }}>
      <Typography variant="h6" gutterBottom>
        Kafka cluster (preview)
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {item.metadata.namespace} / {item.metadata.name}
      </Typography>
      <SectionBox title="Overview">
        <NameValueTable
          rows={[
            { name: 'Mode', value: getClusterMode(item) },
            { name: 'Kafka version', value: getKafkaVersion(item) },
            { name: 'Replicas', value: formatKafkaNodes(summariseKafkaNodes(item, [])) },
            { name: 'Status', value: <ReadyStatus resource={item} /> },
          ]}
        />
      </SectionBox>
      <SectionBox title="Spec">
        <NameValueTable
          rows={[
            { name: 'Kafka replicas', value: item.spec?.kafka?.replicas ?? '-' },
            { name: 'ZooKeeper replicas', value: item.spec?.zookeeper?.replicas ?? '-' },
          ]}
        />
      </SectionBox>
    </Box>
  );
}

function KafkaTopicDetailPreview() {
  const item = mockKafkaTopics[0];
  return (
    <Box sx={{ p: 2, maxWidth: 720 }}>
      <Typography variant="h6" gutterBottom>
        Kafka topic (preview)
      </Typography>
      <SectionBox title="Overview">
        <NameValueTable
          rows={[
            { name: 'Kafka cluster', value: item.metadata.labels?.['strimzi.io/cluster'] ?? '-' },
            { name: 'Partitions', value: item.spec?.partitions ?? '-' },
            { name: 'Replicas', value: item.spec?.replicas ?? '-' },
            { name: 'Status', value: <ReadyStatus resource={item} /> },
          ]}
        />
      </SectionBox>
    </Box>
  );
}

function KafkaUserDetailPreview() {
  const item = mockKafkaUsers[0];
  return (
    <Box sx={{ p: 2, maxWidth: 720 }}>
      <Typography variant="h6" gutterBottom>
        Kafka user (preview)
      </Typography>
      <SectionBox title="Overview">
        <NameValueTable
          rows={[
            { name: 'Kafka cluster', value: item.metadata.labels?.['strimzi.io/cluster'] ?? '-' },
            { name: 'Authentication', value: item.spec.authentication.type },
            { name: 'Authorization', value: item.spec.authorization?.type ?? 'None' },
            { name: 'Status', value: <ReadyStatus resource={item} /> },
          ]}
        />
      </SectionBox>
    </Box>
  );
}

const meta: Meta = {
  title: 'strimzi/DetailPreviews',
  parameters: {
    docs: {
      description: {
        component:
          'Mirrors fields shown on real detail pages. Events, YAML, and ConditionsSection require Headlamp.',
      },
    },
  },
};
export default meta;

type Story = StoryObj;

export const KafkaCluster: Story = {
  render: () => <KafkaClusterDetailPreview />,
};

export const KafkaTopic: Story = {
  render: () => <KafkaTopicDetailPreview />,
};

export const KafkaUser: Story = {
  render: () => <KafkaUserDetailPreview />,
};
