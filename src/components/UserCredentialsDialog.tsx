import React from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from '@mui/material';
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { useResetOnChange } from '../hooks/useResetOnChange';
import { getErrorMessage } from '../utils/errors';
import { decodeUserCredentials, type UserCredentials } from '../utils/userCredentials';

/** The user whose credentials to show. */
export interface CredentialsTarget {
  name: string;
  namespace: string;
  /** Kubernetes cluster the user lives on. */
  cluster: string;
  /** Name of the Secret the User Operator wrote the credentials to. */
  secretName: string;
  authenticationType: string;
}

export interface CredentialsViewProps {
  credentials?: UserCredentials;
  error?: string;
}

/** Shows the credentials, an error, or a spinner while they load. */
export function CredentialsView({ credentials, error }: CredentialsViewProps) {
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout>>();
  React.useEffect(() => () => clearTimeout(timer.current), []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!credentials) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
        <CircularProgress aria-label="Loading credentials" />
      </Box>
    );
  }

  const copy = () => {
    navigator.clipboard
      ?.writeText(credentials.value)
      .then(() => {
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  };

  const isPassword = credentials.kind === 'password';
  return (
    <>
      <TextField
        label={isPassword ? 'Password' : 'Certificate and private key'}
        value={credentials.value}
        multiline
        minRows={isPassword ? 1 : 12}
        maxRows={20}
        fullWidth
        margin="dense"
        InputProps={{ readOnly: true, sx: { fontFamily: 'monospace', fontSize: 13 } }}
      />
      <Button size="small" onClick={copy} sx={{ mt: 1 }}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </>
  );
}

type SecretRead = { data: Record<string, string> | undefined } | { error: unknown };

/**
 * Reads the Secret once, with a plain request. Headlamp's hooks would keep it
 * in their cache, and watch it, after the dialog closes; here it lives only
 * in this component's state.
 */
function useSecretData(target: CredentialsTarget): SecretRead | null {
  const { cluster, namespace, secretName } = target;
  const [read, setRead] = React.useState<SecretRead | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    const path =
      `/api/v1/namespaces/${encodeURIComponent(namespace)}` +
      `/secrets/${encodeURIComponent(secretName)}`;
    ApiProxy.clusterRequest(path, { cluster })
      .then((secret: { data?: Record<string, string> } | null) => {
        if (!cancelled) setRead({ data: secret?.data });
      })
      .catch((error: unknown) => {
        if (!cancelled) setRead({ error });
      });
    return () => {
      cancelled = true;
    };
  }, [cluster, namespace, secretName]);
  return read;
}

/**
 * Reads the Secret and shows it. Mounted only after the user confirms, so
 * the Secret is not requested before that.
 */
function SecretCredentials({ target }: { target: CredentialsTarget }) {
  const read = useSecretData(target);

  if (!read) return <CredentialsView />;
  if ('error' in read) {
    return <CredentialsView error={`Could not read the Secret: ${getErrorMessage(read.error)}`} />;
  }
  let credentials: UserCredentials;
  try {
    credentials = decodeUserCredentials(read.data, target.authenticationType);
  } catch (err: unknown) {
    return <CredentialsView error={getErrorMessage(err)} />;
  }
  return <CredentialsView credentials={credentials} />;
}

export interface UserCredentialsDialogProps {
  /** User to show, or null to keep the dialog closed. */
  target: CredentialsTarget | null;
  onClose: () => void;
}

/**
 * Shows the password or certificate of a KafkaUser. The user must confirm
 * first; only then is the Secret read from the cluster.
 */
export function UserCredentialsDialog({ target, onClose }: UserCredentialsDialogProps) {
  // A new user must be confirmed again.
  const [confirmed, setConfirmed] = React.useState(false);
  useResetOnChange(target, () => setConfirmed(false));

  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      fullWidth
      maxWidth={confirmed ? 'md' : 'sm'}
      aria-labelledby="user-credentials-title"
    >
      <DialogTitle id="user-credentials-title">Credentials of {target?.name}</DialogTitle>
      <DialogContent>
        {confirmed && target ? (
          <SecretCredentials target={target} />
        ) : (
          <>
            <Alert severity="warning" sx={{ mb: 2 }}>
              This shows the user&apos;s credentials in clear text.
            </Alert>
            <DialogContentText>
              Make sure nobody else can see your screen. The cluster may record that you read the
              Secret <strong>{target?.secretName}</strong>.
            </DialogContentText>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{confirmed ? 'Close' : 'Cancel'}</Button>
        {!confirmed && (
          <Button onClick={() => setConfirmed(true)} color="warning" variant="contained">
            Show credentials
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
