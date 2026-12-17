import React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material';
import { findKafkaCluster, type KafkaClusterRef } from '../utils/clusters';
import { topicTargetWarning } from '../utils/resourceHelpers';
import {
  COMPRESSION_TYPES,
  validateTopicForm,
  type TopicFormData,
  type TopicLike,
  isTopicManaged,
} from '../utils/topicForm';
import { useResetOnChange } from '../hooks/useResetOnChange';
import { KafkaTargetFields } from './KafkaTargetFields';
import { TargetWarning } from './TargetWarning';

export interface TopicFormModalProps {
  open: boolean;
  /** Topic being edited. Leave out to create a new one. */
  original?: TopicLike;
  loading: boolean;
  formData: TopicFormData;
  onChange: (form: TopicFormData) => void;
  /** Kafka clusters a new topic can be created on. */
  kafkaClusters: KafkaClusterRef[];
  onCancel: () => void;
  /** Called only when the form is valid. */
  onSubmit: () => void;
}

const BROKER_DEFAULT = 'Empty: use the broker default';

/** Dialog to create or edit a KafkaTopic. */
export function TopicFormModal({
  open,
  original,
  loading,
  formData,
  onChange,
  kafkaClusters,
  onCancel,
  onSubmit,
}: TopicFormModalProps) {
  const isEdit = Boolean(original);
  const [submitted, setSubmitted] = React.useState(false);
  useResetOnChange(open, isOpen => {
    if (isOpen) setSubmitted(false);
  });

  const errors = validateTopicForm(formData, original);
  const target = findKafkaCluster(kafkaClusters, formData)?.jsonData;
  // A field shows its error once it has a value or after a submit attempt,
  // so an empty new form is not full of "Required".
  const errorOf = (field: keyof TopicFormData) =>
    submitted || formData[field] !== '' ? errors[field] : undefined;

  const set = (field: keyof TopicFormData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...formData, [field]: e.target.value });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length === 0) onSubmit();
  };

  const compressionTypes = COMPRESSION_TYPES.includes(formData.compressionType)
    ? COMPRESSION_TYPES
    : [...COMPRESSION_TYPES, formData.compressionType].filter(Boolean);

  const numberField = (field: keyof TopicFormData, label: string, helperText: string) => (
    <TextField
      label={label}
      value={formData[field]}
      onChange={set(field)}
      error={Boolean(errorOf(field))}
      helperText={errorOf(field) ?? helperText}
      inputProps={{ inputMode: 'numeric' }}
      fullWidth
      margin="dense"
    />
  );

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      fullWidth
      maxWidth="sm"
      aria-labelledby="topic-form-title"
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="topic-form-title">{isEdit ? 'Edit topic' : 'Create topic'}</DialogTitle>
        <DialogContent>
          <TextField
            label="Name"
            value={formData.name}
            onChange={set('name')}
            disabled={isEdit}
            error={Boolean(errorOf('name'))}
            helperText={errorOf('name')}
            autoFocus={!isEdit}
            required
            fullWidth
            margin="dense"
          />
          <KafkaTargetFields
            kafkaClusters={kafkaClusters}
            value={formData}
            onChange={target => onChange({ ...formData, ...target })}
            readOnly={isEdit}
            errors={submitted ? errors : {}}
          />
          <TargetWarning message={target && topicTargetWarning(target)} />
          <TargetWarning
            message={
              original && !isTopicManaged(original)
                ? 'The operator does not manage this topic (strimzi.io/managed is "false"), so a change here never reaches Kafka.'
                : undefined
            }
          />
          {numberField(
            'partitions',
            'Partitions',
            isEdit ? 'Can only be increased' : BROKER_DEFAULT
          )}
          {numberField(
            'replicas',
            'Replicas',
            isEdit ? 'A change needs Cruise Control on the Kafka cluster' : BROKER_DEFAULT
          )}
          {numberField('retentionMs', 'Retention (ms)', 'Optional. 604800000 is 7 days')}
          <TextField
            select
            SelectProps={{ native: true }}
            InputLabelProps={{ shrink: true }}
            label="Compression type"
            value={formData.compressionType}
            onChange={set('compressionType')}
            fullWidth
            margin="dense"
          >
            <option value="">Broker default</option>
            {compressionTypes.map(type => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </TextField>
          {numberField('minInSyncReplicas', 'Min in-sync replicas', 'Optional')}
        </DialogContent>
        <DialogActions>
          <Button onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="primary" disabled={loading}>
            {loading ? 'Saving...' : isEdit ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
