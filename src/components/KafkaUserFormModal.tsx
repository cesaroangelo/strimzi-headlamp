import React from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Typography,
} from '@mui/material';
import { Icon } from '@iconify/react';
import { findKafkaCluster, type KafkaClusterRef } from '../utils/clusters';
import { userTargetWarning } from '../utils/resourceHelpers';
import {
  ACL_OPERATIONS,
  ACL_PATTERN_TYPES,
  ACL_RESOURCE_TYPES,
  hasUserFormErrors,
  newAcl,
  validateUserForm,
  type UserFormAcl,
  type UserFormData,
  type UserFormQuotas,
  type UserLike,
} from '../utils/userForm';
import { useResetOnChange } from '../hooks/useResetOnChange';
import { KafkaTargetFields } from './KafkaTargetFields';
import { TargetWarning } from './TargetWarning';

export interface KafkaUserFormModalProps {
  open: boolean;
  /** User being edited. Leave out to create a new one. */
  original?: UserLike;
  loading: boolean;
  formData: UserFormData;
  onChange: (form: UserFormData) => void;
  /** Kafka clusters a new user can be created on. */
  kafkaClusters: KafkaClusterRef[];
  onCancel: () => void;
  /** Called only when the form is valid. */
  onSubmit: () => void;
}

interface AclRuleProps {
  index: number;
  acl: UserFormAcl;
  errors?: { name?: string; operations?: string };
  onChange: (acl: UserFormAcl) => void;
  onRemove: () => void;
}

function AclRule({ index, acl, errors, onChange, onRemove }: AclRuleProps) {
  const setResource = (part: Partial<UserFormAcl['resource']>) =>
    onChange({ ...acl, resource: { ...acl.resource, ...part } });
  const isCluster = acl.resource.type === 'cluster';
  // An existing rule can hold a type the list does not have; keep it selectable.
  const resourceTypes = [...new Set([...ACL_RESOURCE_TYPES, acl.resource.type])];
  const patternTypes = [...new Set([...ACL_PATTERN_TYPES, acl.resource.patternType])];

  return (
    <Box
      role="group"
      aria-label={`ACL rule ${index + 1}`}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, mb: 1.5 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="h4">
          Rule {index + 1}
        </Typography>
        <IconButton size="small" onClick={onRemove} aria-label={`Remove ACL rule ${index + 1}`}>
          <Icon icon="mdi:delete" />
        </IconButton>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, columnGap: 1.5 }}>
        <TextField
          select
          SelectProps={{ native: true }}
          label="Rule type"
          value={acl.type}
          onChange={e => onChange({ ...acl, type: e.target.value as UserFormAcl['type'] })}
          size="small"
          margin="dense"
        >
          <option value="allow">allow</option>
          <option value="deny">deny</option>
        </TextField>
        <TextField
          select
          SelectProps={{ native: true }}
          label="Resource type"
          value={acl.resource.type}
          onChange={e => setResource({ type: e.target.value })}
          size="small"
          margin="dense"
        >
          {resourceTypes.map(type => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </TextField>
        <TextField
          select
          SelectProps={{ native: true }}
          label="Pattern type"
          value={acl.resource.patternType}
          onChange={e => setResource({ patternType: e.target.value })}
          disabled={isCluster}
          size="small"
          margin="dense"
        >
          {patternTypes.map(type => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </TextField>
        <TextField
          label="Resource name"
          value={isCluster ? '' : acl.resource.name}
          onChange={e => setResource({ name: e.target.value })}
          disabled={isCluster}
          error={Boolean(errors?.name)}
          helperText={errors?.name ?? (isCluster ? 'Not used for the cluster' : '* matches all')}
          size="small"
          margin="dense"
        />
        <TextField
          label="Host"
          value={acl.host}
          onChange={e => onChange({ ...acl, host: e.target.value })}
          helperText="* matches any host"
          size="small"
          margin="dense"
        />
      </Box>
      <Autocomplete
        multiple
        size="small"
        options={ACL_OPERATIONS as readonly string[]}
        value={acl.operations}
        onChange={(_event, operations) => onChange({ ...acl, operations })}
        disableCloseOnSelect
        renderInput={params => (
          <TextField
            {...params}
            label="Operations"
            margin="dense"
            error={Boolean(errors?.operations)}
            helperText={errors?.operations}
          />
        )}
      />
    </Box>
  );
}

const QUOTA_FIELDS: Array<{ key: keyof UserFormQuotas; label: string; help: string }> = [
  { key: 'producerByteRate', label: 'Producer byte rate', help: 'Bytes per second' },
  { key: 'consumerByteRate', label: 'Consumer byte rate', help: 'Bytes per second' },
  { key: 'requestPercentage', label: 'Request percentage', help: 'Share of broker CPU time' },
  {
    key: 'controllerMutationRate',
    label: 'Controller mutation rate',
    help: 'Topic and partition changes per second',
  },
];

/** Dialog to create or edit a KafkaUser: authorization, ACL rules and quotas. */
export function KafkaUserFormModal({
  open,
  original,
  loading,
  formData,
  onChange,
  kafkaClusters,
  onCancel,
  onSubmit,
}: KafkaUserFormModalProps) {
  const isEdit = Boolean(original);
  const [submitted, setSubmitted] = React.useState(false);
  useResetOnChange(open, isOpen => {
    if (isOpen) setSubmitted(false);
  });

  const errors = validateUserForm(formData, original);
  const target = findKafkaCluster(kafkaClusters, formData)?.jsonData;
  const nameError = submitted || formData.name !== '' ? errors.name : undefined;

  const setAcl = (index: number, acl: UserFormAcl) =>
    onChange({ ...formData, acls: formData.acls.map((a, i) => (i === index ? acl : a)) });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!hasUserFormErrors(errors)) onSubmit();
  };

  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      fullWidth
      maxWidth="sm"
      aria-labelledby="user-form-title"
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle id="user-form-title">{isEdit ? 'Edit user' : 'Create user'}</DialogTitle>
        <DialogContent>
          <TextField
            label="Name"
            value={formData.name}
            onChange={e => onChange({ ...formData, name: e.target.value })}
            disabled={isEdit}
            error={Boolean(nameError)}
            helperText={nameError}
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
          {isEdit ? (
            <TextField
              label="Authentication"
              value={formData.authenticationType || 'None'}
              disabled
              fullWidth
              margin="dense"
            />
          ) : (
            <TextField
              select
              SelectProps={{ native: true }}
              label="Authentication"
              value={formData.authenticationType}
              onChange={e => onChange({ ...formData, authenticationType: e.target.value })}
              fullWidth
              margin="dense"
            >
              <option value="scram-sha-512">SCRAM-SHA-512</option>
              <option value="tls">TLS</option>
            </TextField>
          )}
          <TextField
            select
            SelectProps={{ native: true }}
            label="Authorization"
            value={formData.authorizationType}
            onChange={e =>
              onChange({
                ...formData,
                authorizationType: e.target.value as UserFormData['authorizationType'],
              })
            }
            fullWidth
            margin="dense"
          >
            <option value="simple">Simple (ACL rules)</option>
            <option value="none">None</option>
          </TextField>

          <TargetWarning
            message={target && userTargetWarning(target, formData.authorizationType === 'simple')}
          />

          {formData.authorizationType === 'simple' && (
            <Box sx={{ mt: 2 }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  mb: 1,
                }}
              >
                <Typography variant="subtitle1" component="h3">
                  ACL rules
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => onChange({ ...formData, acls: [...formData.acls, newAcl()] })}
                >
                  Add rule
                </Button>
              </Box>
              {formData.acls.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                  No rules: the user can connect but has no permissions.
                </Typography>
              )}
              {formData.acls.map((acl, index) => (
                <AclRule
                  key={index}
                  index={index}
                  acl={acl}
                  errors={submitted ? errors.acls?.[index] : undefined}
                  onChange={next => setAcl(index, next)}
                  onRemove={() =>
                    onChange({ ...formData, acls: formData.acls.filter((_, i) => i !== index) })
                  }
                />
              ))}
            </Box>
          )}

          <Typography variant="subtitle1" component="h3" sx={{ mt: 2 }}>
            Quotas
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, columnGap: 1.5 }}>
            {QUOTA_FIELDS.map(({ key, label, help }) => (
              <TextField
                key={key}
                label={label}
                value={formData.quotas[key]}
                onChange={e =>
                  onChange({ ...formData, quotas: { ...formData.quotas, [key]: e.target.value } })
                }
                error={Boolean(errors.quotas?.[key])}
                helperText={errors.quotas?.[key] ?? `Optional. ${help}`}
                inputProps={{ inputMode: 'decimal' }}
                size="small"
                margin="dense"
              />
            ))}
          </Box>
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
