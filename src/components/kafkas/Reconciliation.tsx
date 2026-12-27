import React from 'react';
import { Alert, Button } from '@mui/material';
import { Authorized } from '../Authorized';
import { Kafka } from '../../resources/kafka';
import { pauseReconciliationPatch } from '../../utils/clusterActions';
import { getErrorMessage } from '../../utils/errors';
import { ConfirmDialog } from '../ConfirmDialog';
import type { ToastMessage } from '../Toast';

export interface PauseButtonProps {
  kafka: Kafka;
  /** Receives the message to show once the request has been sent, or has failed. */
  onDone: (toast: ToastMessage) => void;
}

/**
 * Pauses or resumes reconciliation of a Kafka cluster, after a confirmation.
 * Shown only to users who may patch the cluster.
 */
export function PauseButton({ kafka, onDone }: PauseButtonProps) {
  const [confirming, setConfirming] = React.useState(false);
  const paused = kafka.reconciliationPaused;
  const name = kafka.metadata.name;

  const submit = async () => {
    setConfirming(false);
    try {
      await kafka.patch(pauseReconciliationPatch(!paused));
      onDone({
        message: paused
          ? `Reconciliation of "${name}" resumed`
          : `Reconciliation of "${name}" paused`,
        type: 'success',
      });
    } catch (err: unknown) {
      onDone({ message: getErrorMessage(err), type: 'error' });
    }
  };

  return (
    <Authorized item={kafka} authVerb="patch">
      <Button
        size="small"
        variant="outlined"
        color={paused ? 'primary' : 'warning'}
        // Headlamp's dark theme leaves an outlined warning button without its border.
        sx={paused ? undefined : { border: '1px solid' }}
        onClick={() => setConfirming(true)}
      >
        {paused ? 'Resume reconciliation' : 'Pause reconciliation'}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={paused ? 'Resume reconciliation' : 'Pause reconciliation'}
        confirmLabel={paused ? 'Resume' : 'Pause'}
        confirmColor={paused ? 'primary' : 'warning'}
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
      >
        {paused ? (
          <>
            The operator applies the changes made to <strong>{name}</strong> and its node pools
            while it was paused. This can restart pods.
          </>
        ) : (
          <>
            The operator stops managing <strong>{name}</strong> until you resume: it ignores changes
            to the cluster and its node pools, restarts no pods and renews no certificates. Kafka
            keeps running, and topics and users are still managed.
          </>
        )}
      </ConfirmDialog>
    </Authorized>
  );
}

export interface PausedWarningProps {
  /** Kafka cluster to check. Nothing is shown when it is empty. */
  kafkaName: string;
  namespace?: string;
  /** Kubernetes cluster the Kafka cluster runs on. */
  cluster?: string;
}

/**
 * Warns that an action waits for reconciliation to resume. Place it inside
 * a dialog, so the Kafka cluster is read only once the dialog opens.
 */
export function PausedWarning({ kafkaName, namespace, cluster }: PausedWarningProps) {
  if (!kafkaName) return null;
  return <PausedWarningFor kafkaName={kafkaName} namespace={namespace} cluster={cluster} />;
}

function PausedWarningFor({ kafkaName, namespace, cluster }: PausedWarningProps) {
  const [kafka] = Kafka.useGet(kafkaName, namespace, { cluster });
  if (!kafka?.reconciliationPaused) return null;
  return (
    <Alert severity="warning" sx={{ mt: 1 }}>
      Reconciliation of Kafka cluster <strong>{kafkaName}</strong> is paused. The operator acts on
      this only after it resumes.
    </Alert>
  );
}
