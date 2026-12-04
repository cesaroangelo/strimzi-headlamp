import React from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  TextField,
} from '@mui/material';
import type { KafkaClusterRef } from '../../utils/clusters';
import {
  FORM_MODES,
  MODE_HELP,
  validateRebalanceForm,
  type FormMode,
  type RebalanceFormData,
} from '../../utils/rebalance';
import { useResetOnChange } from '../../hooks/useResetOnChange';
import { KafkaTargetFields } from '../KafkaTargetFields';

export interface RebalanceFormModalProps {
  open: boolean;
  loading: boolean;
  formData: RebalanceFormData;
  onChange: (form: RebalanceFormData) => void;
  /** Kafka clusters that run Cruise Control. */
  kafkaClusters: KafkaClusterRef[];
  onCancel: () => void;
  /** Called only when the form is valid. */
  onSubmit: () => void;
}

/** Dialog to create a KafkaRebalance. */
export function RebalanceFormModal({
  open,
  loading,
  formData,
  onChange,
  kafkaClusters,
  onCancel,
  onSubmit,
}: RebalanceFormModalProps) {
  const [submitted, setSubmitted] = React.useState(false);
  useResetOnChange(open, isOpen => {
    if (isOpen) setSubmitted(false);
  });

  const errors = validateRebalanceForm(formData);
  const errorOf = (field: 'name' | 'brokers' | 'goals') =>
    submitted || formData[field] !== '' ? errors[field] : undefined;
  const set = (field: 'name' | 'brokers' | 'goals') => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...formData, [field]: e.target.value });
  const noCluster = kafkaClusters.length === 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length === 0) onSubmit();
  };

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      fullWidth
      maxWidth="sm"
      aria-labelledby="rebalance-form-title"
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="rebalance-form-title">Create rebalance</DialogTitle>
        <DialogContent>
          {noCluster && (
            <Alert severity="info" sx={{ mb: 1 }}>
              No Kafka cluster in view runs Cruise Control. Add <code>cruiseControl: {'{}'}</code>{' '}
              to the spec of a Kafka cluster first.
            </Alert>
          )}
          <TextField
            label="Name"
            value={formData.name}
            onChange={set('name')}
            error={Boolean(errorOf('name'))}
            helperText={errorOf('name')}
            autoFocus
            required
            fullWidth
            margin="dense"
          />
          <KafkaTargetFields
            kafkaClusters={kafkaClusters}
            value={formData}
            onChange={target => onChange({ ...formData, ...target })}
            errors={submitted ? errors : {}}
          />
          <TextField
            select
            SelectProps={{ native: true }}
            InputLabelProps={{ shrink: true }}
            label="Mode"
            value={formData.mode}
            onChange={e => onChange({ ...formData, mode: e.target.value as FormMode })}
            helperText={MODE_HELP[formData.mode]}
            fullWidth
            margin="dense"
          >
            {FORM_MODES.map(mode => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </TextField>
          {formData.mode !== 'full' && (
            <TextField
              label="Broker IDs"
              value={formData.brokers}
              onChange={set('brokers')}
              error={Boolean(errorOf('brokers'))}
              helperText={
                errorOf('brokers') ?? 'Separated by commas. The node pool page lists the IDs'
              }
              required
              fullWidth
              margin="dense"
            />
          )}
          <TextField
            label="Goals"
            value={formData.goals}
            onChange={set('goals')}
            error={Boolean(errorOf('goals'))}
            helperText={
              errorOf('goals') ?? 'Optional. Empty uses the goals of the cluster’s Cruise Control'
            }
            fullWidth
            margin="dense"
          />
          {formData.goals.trim() !== '' && (
            <FormControlLabel
              sx={{ display: 'flex' }}
              control={
                <Checkbox
                  checked={formData.skipHardGoalCheck}
                  onChange={e => onChange({ ...formData, skipHardGoalCheck: e.target.checked })}
                />
              }
              label="Allow goals that leave out the hard goals"
            />
          )}
          <FormControlLabel
            sx={{ display: 'flex' }}
            control={
              <Checkbox
                checked={formData.autoApprove}
                onChange={e => onChange({ ...formData, autoApprove: e.target.checked })}
              />
            }
            label="Approve automatically"
          />
          {formData.autoApprove && (
            <Alert severity="warning">
              The rebalance starts as soon as the proposal is ready, without a review.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="primary" disabled={loading || noCluster}>
            {loading ? 'Creating...' : 'Create'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
