import React from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material';
import { useResetOnChange } from '../../hooks/useResetOnChange';
import type { KafkaNodePool } from '../../resources/kafkaNodePool';
import { getErrorMessage } from '../../utils/errors';
import { scalePatch } from '../../utils/nodePools';
import { validateInteger } from '../../utils/validation';
import { PausedWarning } from '../kafkas/Reconciliation';
import type { ToastMessage } from '../Toast';

export interface ScaleDialogProps {
  /** Node pool to scale, or null to keep the dialog closed. */
  pool: KafkaNodePool | null;
  onClose: () => void;
  /** Receives the message to show once the pool has been scaled. */
  onDone: (toast: ToastMessage) => void;
}

/** Dialog to change the number of nodes in a node pool. */
export function ScaleDialog({ pool, onClose, onDone }: ScaleDialogProps) {
  const [value, setValue] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // The caller passes the pool the user clicked and keeps it until the
  // dialog closes, so this runs once per opening.
  useResetOnChange(pool, opened => {
    if (!opened) return;
    setValue(String(opened.replicas));
    setError(null);
    setSaving(false);
  });

  const current = pool?.replicas ?? 0;
  const invalid = validateInteger(value, { required: true, min: 0 });
  const next = invalid ? current : Number(value);
  const unchanged = next === current;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pool || invalid || unchanged) return;
    setSaving(true);
    setError(null);
    try {
      await pool.patch(scalePatch(next));
      onDone({
        message: `Node pool "${pool.metadata.name}" scaled to ${next}`,
        type: 'success',
      });
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={pool !== null}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="scale-dialog-title"
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="scale-dialog-title">Scale node pool {pool?.metadata.name}</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 1 }}>
              {error}
            </Alert>
          )}
          <TextField
            label="Replicas"
            value={value}
            onChange={e => setValue(e.target.value)}
            error={Boolean(invalid)}
            helperText={invalid ?? `Currently ${current}`}
            inputProps={{ inputMode: 'numeric' }}
            autoFocus
            fullWidth
            margin="dense"
          />
          {!invalid && next < current && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              Scaling down removes the nodes with the highest IDs. The operator refuses it while one
              of them is a broker that still holds partitions.
            </Alert>
          )}
          {pool && (
            <PausedWarning
              kafkaName={pool.kafkaClusterName}
              namespace={pool.metadata.namespace}
              cluster={pool.cluster}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="primary"
            disabled={saving || Boolean(invalid) || unchanged}
          >
            {saving ? 'Saving...' : 'Scale'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
