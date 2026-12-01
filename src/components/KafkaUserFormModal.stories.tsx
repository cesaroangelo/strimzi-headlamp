import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { emptyUserForm, userToForm, type UserFormData, type UserLike } from '../utils/userForm';
import { KafkaUserFormModal } from './KafkaUserFormModal';

const mockClusters = [
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'test-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'other-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'default', name: 'demo-kafka' } },
];

const target = { k8sCluster: 'dev', namespace: 'kafka', cluster: 'test-cluster' };

function UserModalHarness({
  initial = {},
  original,
}: {
  initial?: Partial<UserFormData>;
  original?: UserLike;
}) {
  const [formData, setFormData] = React.useState(() =>
    original ? userToForm(original, 'dev') : emptyUserForm({ ...target, ...initial })
  );

  return (
    <KafkaUserFormModal
      open
      original={original}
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
  title: 'strimzi/KafkaUserFormModal',
  parameters: {
    docs: {
      description: {
        component: 'Dialog to create or edit a Kafka user, as used by the user list.',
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
            type: 'allow',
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

const existingUser: UserLike = {
  metadata: {
    name: 'orders-app',
    namespace: 'kafka',
    labels: { 'strimzi.io/cluster': 'test-cluster' },
  },
  spec: {
    authentication: { type: 'scram-sha-512' },
    authorization: {
      type: 'simple',
      acls: [
        {
          resource: { type: 'topic', name: 'orders', patternType: 'prefix' },
          operations: ['Read'],
        },
        { type: 'deny', resource: { type: 'cluster' }, operations: ['Alter'] },
      ],
    },
    quotas: { producerByteRate: 1048576 },
  },
};

export const EditUser: Story = {
  render: () => <UserModalHarness original={existingUser} />,
};
