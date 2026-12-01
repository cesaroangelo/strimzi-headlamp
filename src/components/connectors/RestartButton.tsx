import React from 'react';
import { Button } from '@mui/material';
import { AuthVisible } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KafkaConnector } from '../../resources/kafkaConnector';
import { restartConnectorPatch, restartTaskPatch } from '../../utils/connectorActions';
import { getErrorMessage } from '../../utils/errors';
import { ConfirmDialog } from '../ConfirmDialog';
import type { ToastMessage } from '../Toast';

export interface RestartButtonProps {
  connector: KafkaConnector;
  /** Task to restart. Leave out to restart the connector itself. */
  taskId?: number;
  /** Receives the message to show once the request has been sent, or has failed. */
  onDone: (toast: ToastMessage) => void;
}

/**
 * Asks the operator to restart a connector or one of its tasks.
 *
 * Strimzi restarts when it finds an annotation on the KafkaConnector and
 * removes it afterwards, so the button stays disabled while the annotation is
 * still there. Shown only for a connector that is meant to run, and only to
 * users who may patch it.
 */
export function RestartButton({ connector, taskId, onDone }: RestartButtonProps) {
  const [confirming, setConfirming] = React.useState(false);

  if (connector.desiredState !== 'running') return null;

  const isTask = taskId !== undefined;
  const what = isTask ? `task ${taskId} of connector` : 'connector';
  const requested = isTask ? connector.taskRestartRequested === taskId : connector.restartRequested;

  const restart = async () => {
    setConfirming(false);
    const name = connector.metadata.name;
    try {
      await connector.patch(isTask ? restartTaskPatch(taskId) : restartConnectorPatch());
      onDone({
        message: isTask
          ? `Restart of task ${taskId} of "${name}" requested`
          : `Restart of connector "${name}" requested`,
        type: 'success',
      });
    } catch (err: unknown) {
      onDone({ message: getErrorMessage(err), type: 'error' });
    }
  };

  return (
    <AuthVisible item={connector} authVerb="patch">
      <Button
        size="small"
        variant="outlined"
        disabled={requested}
        onClick={() => setConfirming(true)}
        aria-label={isTask ? `Restart task ${taskId}` : undefined}
      >
        {requested ? 'Restart requested' : 'Restart'}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={isTask ? 'Restart task' : 'Restart connector'}
        confirmLabel="Restart"
        onConfirm={restart}
        onCancel={() => setConfirming(false)}
      >
        Restart {what} <strong>{connector.metadata.name}</strong>? The operator restarts it at its
        next reconciliation.
      </ConfirmDialog>
    </AuthVisible>
  );
}
