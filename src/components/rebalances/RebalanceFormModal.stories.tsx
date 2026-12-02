import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { emptyRebalanceForm, type RebalanceFormData } from '../../utils/rebalance';
import { RebalanceFormModal } from './RebalanceFormModal';

const clusters = [{ cluster: 'dev', metadata: { namespace: 'kafka', name: 'my-cluster' } }];

function Harness({
  start,
  noCluster,
}: {
  start?: Partial<RebalanceFormData>;
  noCluster?: boolean;
}) {
  const [formData, setFormData] = React.useState(() =>
    emptyRebalanceForm({ k8sCluster: 'dev', namespace: 'kafka', cluster: 'my-cluster', ...start })
  );
  return (
    <RebalanceFormModal
      open
      loading={false}
      formData={formData}
      onChange={setFormData}
      kafkaClusters={noCluster ? [] : clusters}
      onCancel={() => {}}
      onSubmit={() => {}}
    />
  );
}

const meta: Meta = {
  title: 'strimzi/RebalanceFormModal',
  parameters: {
    docs: {
      description: { component: 'Dialog to create a KafkaRebalance, as used by the list.' },
    },
  },
};
export default meta;

type Story = StoryObj;

export const Full: Story = { render: () => <Harness /> };

export const AddBrokers: Story = {
  render: () => (
    <Harness
      start={{
        name: 'grow',
        mode: 'add-brokers',
        brokers: '13',
        goals: 'RackAwareGoal',
        autoApprove: true,
      }}
    />
  ),
};

export const NoCruiseControl: Story = { render: () => <Harness noCluster /> };
