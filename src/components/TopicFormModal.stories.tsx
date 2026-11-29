import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { emptyTopicForm, topicToForm, type TopicLike } from '../utils/topicForm';
import { TopicFormModal } from './TopicFormModal';

const mockClusters = [
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'test-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'kafka', name: 'other-cluster' } },
  { cluster: 'dev', metadata: { namespace: 'default', name: 'demo-kafka' } },
];

const existingTopic: TopicLike = {
  metadata: {
    name: 'headlamp-demo-basic',
    namespace: 'kafka',
    labels: { 'strimzi.io/cluster': 'test-cluster' },
  },
  spec: {
    partitions: 3,
    replicas: 1,
    config: { 'retention.ms': 7200000, 'compression.type': 'snappy' },
  },
};

function TopicModalHarness({ original, loading }: { original?: TopicLike; loading?: boolean }) {
  const [formData, setFormData] = React.useState(() =>
    original
      ? topicToForm(original, 'dev')
      : emptyTopicForm({ k8sCluster: 'dev', namespace: 'kafka', cluster: 'test-cluster' })
  );

  return (
    <TopicFormModal
      open
      original={original}
      loading={Boolean(loading)}
      formData={formData}
      onChange={setFormData}
      kafkaClusters={mockClusters}
      onCancel={() => {}}
      onSubmit={() => {}}
    />
  );
}

const meta: Meta = {
  title: 'strimzi/TopicFormModal',
  parameters: {
    docs: {
      description: {
        component: 'Dialog to create or edit a Kafka topic, as used by the topic list.',
      },
    },
  },
};

export default meta;

type Story = StoryObj;

export const CreateTopic: Story = {
  render: () => <TopicModalHarness />,
};

export const EditTopic: Story = {
  render: () => <TopicModalHarness original={existingTopic} />,
};

export const SubmitLoading: Story = {
  render: () => <TopicModalHarness loading />,
};
