import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  emptyTopicForm,
  topicToForm,
  type TopicFormData,
  type TopicLike,
} from '../utils/topicForm';
import { TopicFormModal } from './TopicFormModal';

const kafkaClusters = [
  { cluster: 'east', metadata: { namespace: 'dev', name: 'sandbox' } },
  { cluster: 'east', metadata: { namespace: 'prod', name: 'orders-kafka' } },
  { cluster: 'east', metadata: { namespace: 'prod', name: 'billing-kafka' } },
];

function Harness({
  initial,
  original,
  onSubmit,
}: {
  initial: TopicFormData;
  original?: TopicLike;
  onSubmit: (form: TopicFormData) => void;
}) {
  const [form, setForm] = React.useState(initial);
  return (
    <TopicFormModal
      open
      original={original}
      loading={false}
      formData={form}
      onChange={setForm}
      kafkaClusters={kafkaClusters}
      onCancel={() => {}}
      onSubmit={() => onSubmit(form)}
    />
  );
}

const target = { k8sCluster: 'east', namespace: 'dev', cluster: 'sandbox' };

const nameField = () => screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;

describe('TopicFormModal, creating', () => {
  it('labels every field, so it works with a screen reader', () => {
    render(<Harness initial={emptyTopicForm(target)} onSubmit={vi.fn()} />);

    expect(nameField()).toBeTruthy();
    for (const label of [
      'Namespace',
      'Kafka cluster',
      'Partitions',
      'Replicas',
      'Retention (ms)',
      'Compression type',
      'Min in-sync replicas',
    ]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    expect(screen.getByRole('dialog', { name: 'Create topic' })).toBeTruthy();
  });

  it('does not submit an empty form, and says what is missing', () => {
    const onSubmit = vi.fn();
    render(<Harness initial={emptyTopicForm(target)} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Required')).toBeTruthy();
  });

  it('does not submit without a Kafka cluster', () => {
    const onSubmit = vi.fn();
    render(
      <TopicFormModal
        open
        loading={false}
        formData={emptyTopicForm({ name: 'orders' })}
        onChange={() => {}}
        kafkaClusters={[]}
        onCancel={() => {}}
        onSubmit={onSubmit}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('No namespace has a Kafka cluster')).toBeTruthy();
  });

  it('submits a valid form', () => {
    const onSubmit = vi.fn();
    render(<Harness initial={emptyTopicForm(target)} onSubmit={onSubmit} />);

    fireEvent.change(nameField(), { target: { value: 'orders' } });
    fireEvent.change(screen.getByLabelText('Partitions'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'orders', partitions: '6', ...target })
    );
  });

  it('shows an error as soon as a value is invalid', () => {
    render(<Harness initial={emptyTopicForm(target)} onSubmit={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Partitions'), { target: { value: '0' } });

    expect(screen.getByText('Must be at least 1')).toBeTruthy();
  });

  it('moves to the first Kafka cluster of the namespace the user picks', () => {
    const onSubmit = vi.fn();
    render(<Harness initial={emptyTopicForm({ ...target, name: 'orders' })} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Namespace'), { target: { value: 'prod' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ namespace: 'prod', cluster: 'billing-kafka' })
    );
  });

  it('fills the target when the Kafka clusters load after the form opened', () => {
    const onSubmit = vi.fn();
    function LateClusters() {
      const [form, setForm] = React.useState(emptyTopicForm({ name: 'orders' }));
      const [clusters, setClusters] = React.useState<typeof kafkaClusters>([]);
      return (
        <>
          <button onClick={() => setClusters(kafkaClusters)}>load</button>
          <TopicFormModal
            open
            loading={false}
            formData={form}
            onChange={setForm}
            kafkaClusters={clusters}
            onCancel={() => {}}
            onSubmit={() => onSubmit(form)}
          />
        </>
      );
    }
    render(<LateClusters />);

    // The dialog hides the rest of the page from assistive technology.
    fireEvent.click(screen.getByRole('button', { name: 'load', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining(target));
  });

  it('asks for the Kubernetes cluster only when there are several', () => {
    const { rerender } = render(
      <TopicFormModal
        open
        loading={false}
        formData={emptyTopicForm(target)}
        onChange={() => {}}
        kafkaClusters={kafkaClusters}
        onCancel={() => {}}
        onSubmit={() => {}}
      />
    );
    expect(screen.queryByLabelText('Kubernetes cluster')).toBeNull();

    rerender(
      <TopicFormModal
        open
        loading={false}
        formData={emptyTopicForm(target)}
        onChange={() => {}}
        kafkaClusters={[
          ...kafkaClusters,
          { cluster: 'west', metadata: { namespace: 'prod', name: 'orders-kafka' } },
        ]}
        onCancel={() => {}}
        onSubmit={() => {}}
      />
    );
    expect(screen.getByLabelText('Kubernetes cluster')).toBeTruthy();
  });
});

describe('TopicFormModal, editing', () => {
  const original: TopicLike = {
    metadata: {
      name: 'orders',
      namespace: 'prod',
      labels: { 'strimzi.io/cluster': 'orders-kafka' },
    },
    spec: { partitions: 6, replicas: 3 },
  };

  it('locks the fields that cannot change', () => {
    render(
      <Harness initial={topicToForm(original, 'east')} original={original} onSubmit={vi.fn()} />
    );

    expect(screen.getByRole('dialog', { name: 'Edit topic' })).toBeTruthy();
    expect(nameField().disabled).toBe(true);
    expect((screen.getByLabelText('Namespace') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Kafka cluster') as HTMLInputElement).disabled).toBe(true);
  });

  it('refuses to remove partitions', () => {
    const onSubmit = vi.fn();
    render(
      <Harness initial={topicToForm(original, 'east')} original={original} onSubmit={onSubmit} />
    );

    fireEvent.change(screen.getByLabelText('Partitions'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot remove partitions/)).toBeTruthy();
  });

  it('warns that a change to an unmanaged topic never reaches Kafka', () => {
    const unmanaged: TopicLike = {
      ...original,
      metadata: { ...original.metadata, annotations: { 'strimzi.io/managed': 'false' } },
    };
    const { unmount } = render(
      <Harness initial={topicToForm(unmanaged, 'east')} original={unmanaged} onSubmit={vi.fn()} />
    );
    expect(screen.getByText(/does not manage this topic/)).toBeTruthy();
    unmount();

    render(
      <Harness initial={topicToForm(original, 'east')} original={original} onSubmit={vi.fn()} />
    );
    expect(screen.queryByText(/does not manage this topic/)).toBeNull();
  });

  it('shows an unusual compression type instead of dropping it', () => {
    const odd: TopicLike = {
      ...original,
      spec: { ...original.spec, config: { 'compression.type': 'none' } },
    };
    render(<Harness initial={topicToForm(odd, 'east')} original={odd} onSubmit={vi.fn()} />);

    expect((screen.getByLabelText('Compression type') as HTMLSelectElement).value).toBe('none');
  });
});

describe('TopicFormModal, target cluster', () => {
  it('warns when the Kafka cluster runs no Topic Operator', () => {
    const withoutOperator = {
      cluster: 'east',
      metadata: { namespace: 'dev', name: 'sandbox' },
      jsonData: { metadata: { name: 'sandbox' }, spec: { entityOperator: { userOperator: {} } } },
    };
    render(
      <TopicFormModal
        open
        loading={false}
        formData={emptyTopicForm(target)}
        onChange={vi.fn()}
        kafkaClusters={[withoutOperator]}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByRole('alert').textContent).toMatch(/"sandbox" runs no Topic Operator/);
  });

  it('does not warn when the Kafka cluster runs one', () => {
    const withOperator = {
      cluster: 'east',
      metadata: { namespace: 'dev', name: 'sandbox' },
      jsonData: { metadata: { name: 'sandbox' }, spec: { entityOperator: { topicOperator: {} } } },
    };
    render(
      <TopicFormModal
        open
        loading={false}
        formData={emptyTopicForm(target)}
        onChange={vi.fn()}
        kafkaClusters={[withOperator]}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
