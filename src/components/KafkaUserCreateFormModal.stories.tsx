import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { emptyUserForm, type UserFormData } from '../utils/userForm';
import { KafkaUserCreateFormModal } from './KafkaUserCreateFormModal';

const mockClusters = [
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'test-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'other-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'default', name: 'demo-kafka' } },
];

const target = { k8sCluster: 'dev', namespace: 'kafka', cluster: 'test-cluster' };

function UserModalHarness({ initial }: { initial: Partial<UserFormData> }) {
  const [formData, setFormData] = React.useState(() => emptyUserForm({ ...target, ...initial }));

  return (
    <KafkaUserCreateFormModal
      open
      loading={false}
      formData={formData}
      onChange={setFormData}
      kafkaClusters={mockClusters}
      onCancel={() => {}}
      onSubmit={() => {}}
    />
  );
}

const meta: Meta = {
  title: 'strimzi/KafkaUserCreateFormModal',
  parameters: {
    docs: {
      description: {
        component: 'Dialog to create a Kafka user, as used by the user list.',
      },
    },
  },
};

export default meta;

type Story = StoryObj;

export const CreateUser: Story = {
  render: () => <UserModalHarness initial={{ name: 'demo-user', authorizationType: 'none' }} />,
};

export const WithSimpleAuthAndAcls: Story = {
  render: () => (
    <UserModalHarness
      initial={{
        name: 'demo-user',
        acls: [
          {
            resource: { type: 'topic', name: 'my-topic', patternType: 'literal' },
            operations: ['Read', 'Write'],
            host: '*',
          },
        ],
      }}
    />
  ),
};

export const TlsAuth: Story = {
  render: () => (
    <UserModalHarness
      initial={{ name: 'tls-user', authenticationType: 'tls', authorizationType: 'none' }}
    />
  ),
};
