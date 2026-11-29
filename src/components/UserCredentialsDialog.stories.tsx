import React from 'react';
import { Box } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react';
import { CredentialsView } from './UserCredentialsDialog';

const meta: Meta<typeof CredentialsView> = {
  title: 'strimzi/UserCredentials',
  component: CredentialsView,
  decorators: [
    Story => (
      <Box sx={{ maxWidth: 720 }}>
        <Story />
      </Box>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Content of the credentials dialog. The dialog reads the Secret only after the user confirms.',
      },
    },
  },
};

export default meta;

type Story = StoryObj<typeof CredentialsView>;

export const Password: Story = {
  args: { credentials: { kind: 'password', value: 'example-password-1234' } },
};

export const Certificate: Story = {
  args: {
    credentials: {
      kind: 'certificate',
      value:
        'Certificate:\n-----BEGIN CERTIFICATE-----\nMIIB...example\n-----END CERTIFICATE-----\n\n' +
        'Private Key:\n-----BEGIN PRIVATE KEY-----\nMIIE...example\n-----END PRIVATE KEY-----',
    },
  },
};

export const Loading: Story = { args: {} };

export const Failed: Story = {
  args: { error: 'Could not read the Secret: secrets "demo-user" is forbidden' },
};
