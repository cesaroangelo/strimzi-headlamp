/**
 * ResourceEditor needs the Monaco bundle that Headlamp provides, so there is
 * no live preview here. Use Headlamp with a cluster to try it.
 */
import React from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { Meta, StoryObj } from '@storybook/react';

function ResourceEditorNote() {
  return (
    <Box sx={{ p: 2, maxWidth: 560 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>ResourceEditor</strong> opens from the topology view when you click the Kafka
        cluster or a node pool. It uses <code>@monaco-editor/react</code>.
      </Alert>
      <Typography variant="body2" color="text.secondary">
        Run the plugin in Headlamp, open a Kafka cluster topology, and click the cluster or a node
        pool to see this component.
      </Typography>
    </Box>
  );
}

const meta: Meta = {
  title: 'strimzi/ResourceEditor',
  parameters: {
    docs: {
      description: {
        component: 'No live preview in Storybook: it needs the Monaco bundle from Headlamp.',
      },
    },
  },
};
export default meta;

type Story = StoryObj;

export const Documentation: Story = {
  render: () => <ResourceEditorNote />,
};
