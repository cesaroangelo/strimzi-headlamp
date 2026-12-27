import React from 'react';
import { Button } from '@mui/material';
import type { KafkaConnector, KafkaConnectorState } from '../../resources/kafkaConnector';
import { getErrorMessage } from '../../utils/errors';
import { Authorized } from '../Authorized';
import { ConfirmDialog } from '../ConfirmDialog';
import type { ToastMessage } from '../Toast';

/** The action offered in each desired state: what it is called, and the state it asks for. */
const ACTIONS: Record<
  KafkaConnectorState,
  { label: string; target: KafkaConnectorState; done: string }
> = {
  running: { label: 'Pause', target: 'paused', done: 'paused' },
  paused: { label: 'Resume', target: 'running', done: 'resumed' },
  stopped: { label: 'Start', target: 'running', done: 'started' },
};

export interface StateButtonProps {
  connector: KafkaConnector;
  /** Receives the message to show once the request has been sent, or has failed. */
  onDone: (toast: ToastMessage) => void;
}

/**
 * Pauses, resumes or starts a connector, after a confirmation. It patches
 * `spec.state` alone, so it is safe on connectors kept as YAML elsewhere.
 * Shown only to users who may patch the connector.
 */
export function StateButton({ connector, onDone }: StateButtonProps) {
  // The action asked for, kept while the dialog closes: the connector changes under it.
  const [asked, setAsked] = React.useState(ACTIONS.running);
  const [confirming, setConfirming] = React.useState(false);
  const action = ACTIONS[connector.desiredState];
  const name = connector.metadata.name;

  const submit = async () => {
    setConfirming(false);
    try {
      await connector.patch({ spec: { state: asked.target } });
      onDone({ message: `Connector "${name}" ${asked.done}`, type: 'success' });
    } catch (err: unknown) {
      onDone({ message: getErrorMessage(err), type: 'error' });
    }
  };

  const pausing = asked.target === 'paused';

  return (
    <Authorized item={connector} authVerb="patch">
      <Button
        size="small"
        variant="contained"
        color={action.target === 'paused' ? 'warning' : 'primary'}
        onClick={() => {
          setAsked(action);
          setConfirming(true);
        }}
      >
        {action.label}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={`${asked.label} connector`}
        confirmLabel={asked.label}
        confirmColor={pausing ? 'warning' : 'primary'}
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
      >
        {asked.label} connector <strong>{name}</strong>?{' '}
        {pausing
          ? 'It moves no data until you resume it, then goes on from where it stopped.'
          : 'It goes on from where it stopped.'}
      </ConfirmDialog>
    </Authorized>
  );
}
