import React from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import Editor from '@monaco-editor/react';
import { useResetOnChange } from '../hooks/useResetOnChange';
import { getErrorMessage } from '../utils/errors';

/** What the editor needs from a resource. KubeObject instances match it. */
export interface EditableObject {
  kind: string;
  metadata: { name: string };
  jsonData: object;
  /** Replaces the resource on the cluster it came from. */
  update: (data: never) => Promise<unknown>;
}

interface ResourceEditorProps {
  /** Resource to edit, or null to keep the editor closed. */
  resource: EditableObject | null;
  onClose: () => void;
  onSaved?: (resource: EditableObject) => void;
}

/**
 * JSON editor for a single resource.
 *
 * Saving sends the whole object back with the `resourceVersion` it was
 * opened with. If the resource changed in the meantime the API server
 * refuses the save, so a concurrent change is never overwritten.
 */
export function ResourceEditor({ resource, onClose, onSaved }: ResourceEditorProps) {
  const theme = useTheme();
  const [content, setContent] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // The caller passes the object the user clicked and keeps it until the
  // editor closes, so this runs once per opening and never replaces what the
  // user is typing.
  useResetOnChange(resource, opened => {
    if (!opened) return;
    setContent(JSON.stringify(opened.jsonData, null, 2));
    setError(null);
    setSaving(false);
  });

  const handleSave = async () => {
    if (!resource) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (err: unknown) {
      setError(`Invalid JSON: ${getErrorMessage(err)}`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await resource.update(parsed as never);
      onSaved?.(resource);
      onClose();
    } catch (err: unknown) {
      setError(`Could not save: ${getErrorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={resource !== null}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby="resource-editor-title"
    >
      <DialogTitle id="resource-editor-title">
        Edit {resource?.kind} {resource?.metadata.name}
      </DialogTitle>
      <DialogContent sx={{ height: '65vh', display: 'flex', flexDirection: 'column', gap: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <div style={{ flex: 1, minHeight: 0 }}>
          <Editor
            language="json"
            value={content}
            theme={theme.palette.mode === 'dark' ? 'vs-dark' : 'light'}
            onChange={(value: string | undefined) => {
              if (value !== undefined) setContent(value);
            }}
            options={{
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontSize: 13,
              wordWrap: 'on',
            }}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={handleSave} variant="contained" color="primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
