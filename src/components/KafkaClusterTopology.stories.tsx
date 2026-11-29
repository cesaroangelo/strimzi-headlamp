/**
 * KafkaClusterTopology reads live resources through Headlamp, so there is no
 * live preview here. Use Headlamp with a cluster to try it.
 */
import React from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { Meta, StoryObj } from '@storybook/react';

function TopologyNote() {
  return (
    <Box sx={{ p: 2, maxWidth: 640 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        The interactive topology graph is rendered by <strong>KafkaClusterTopology</strong> inside{' '}
        <strong>KafkaTopologyModal</strong> in the real app.
      </Alert>
      <Typography variant="body2" color="text.secondary">
        Open <strong>Strimzi → Kafka Clusters</strong> in Headlamp and click <strong>View</strong>{' '}
        in the Topology column to see node pools, pod sets, pods and the zoom controls.
      </Typography>
    </Box>
  );
}

const meta: Meta = {
  title: 'strimzi/KafkaClusterTopology',
  parameters: {
    docs: {
      description: {
        component: 'Topology graph is not bundled in Storybook; use Headlamp with a cluster.',
      },
    },
  },
};
export default meta;

type Story = StoryObj;

export const Documentation: Story = {
  render: () => <TopologyNote />,
};
