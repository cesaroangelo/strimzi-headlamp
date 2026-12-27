import React from 'react';
import { Button } from '@mui/material';
import { Authorized } from '../Authorized';
import type { KafkaRebalance } from '../../resources/kafkaRebalance';
import { getErrorMessage } from '../../utils/errors';
import {
  rebalanceActions,
  rebalancePatch,
  stateCondition,
  timeAgo,
  type RebalanceAction,
} from '../../utils/rebalance';
import { ConfirmDialog } from '../ConfirmDialog';
import type { ToastMessage } from '../Toast';

const LABELS: Record<RebalanceAction, string> = {
  approve: 'Approve',
  refresh: 'Refresh',
  stop: 'Stop',
};

const DONE: Record<RebalanceAction, string> = {
  approve: 'approved',
  refresh: 'refresh requested',
  stop: 'stop requested',
};

export interface RebalanceActionsProps {
  rebalance: KafkaRebalance;
  onDone: (toast: ToastMessage) => void;
}

/**
 * The actions the rebalance accepts in its state: approve or refresh a
 * proposal, stop a running rebalance. While the operator has not acted on a
 * request, the buttons stay disabled and the requested one says so.
 * Approving and stopping ask for a confirmation; refreshing is harmless.
 */
export function RebalanceActions({ rebalance, onDone }: RebalanceActionsProps) {
  const [confirming, setConfirming] = React.useState<RebalanceAction | null>(null);
  const actions = rebalance.isTemplate ? [] : rebalanceActions(rebalance.state);
  const pending = rebalance.pendingAction;
  const name = rebalance.metadata.name;

  if (actions.length === 0) return null;

  const send = async (action: RebalanceAction) => {
    setConfirming(null);
    try {
      await rebalance.patch(rebalancePatch(action));
      onDone({ message: `Rebalance "${name}" ${DONE[action]}`, type: 'success' });
    } catch (err: unknown) {
      onDone({ message: getErrorMessage(err), type: 'error' });
    }
  };

  const proposalAge = timeAgo(stateCondition(rebalance.jsonData)?.lastTransitionTime);

  return (
    <Authorized item={rebalance} authVerb="patch">
      {actions.map(action => (
        <Button
          key={action}
          size="small"
          variant={action === 'approve' ? 'contained' : 'outlined'}
          color={action === 'stop' ? 'warning' : 'primary'}
          disabled={pending !== undefined}
          onClick={() => (action === 'refresh' ? send(action) : setConfirming(action))}
          // Headlamp's dark theme leaves an outlined warning button without its border.
          sx={action === 'stop' ? { border: '1px solid' } : undefined}
        >
          {pending === action ? `${LABELS[action]} requested` : LABELS[action]}
        </Button>
      ))}
      <ConfirmDialog
        open={confirming === 'approve'}
        title="Approve rebalance"
        confirmLabel="Approve"
        onConfirm={() => send('approve')}
        onCancel={() => setConfirming(null)}
      >
        Start rebalance <strong>{name}</strong>? Cruise Control moves partitions between brokers,
        which adds load to the cluster until it finishes.
        {proposalAge && (
          <>
            {' '}
            The proposal is from {proposalAge}: refresh it first if the cluster has changed since.
          </>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirming === 'stop'}
        title="Stop rebalance"
        confirmLabel="Stop"
        confirmColor="warning"
        onConfirm={() => send('stop')}
        onCancel={() => setConfirming(null)}
      >
        Stop rebalance <strong>{name}</strong>? Cruise Control finishes the moves in progress, then
        stops. The moves already done stay, so the cluster can be less balanced than before.
      </ConfirmDialog>
    </Authorized>
  );
}
