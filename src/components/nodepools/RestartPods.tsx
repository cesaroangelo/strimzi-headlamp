import React from 'react';
import { Button } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { AuthVisible } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KafkaNodePool } from '../../resources/kafkaNodePool';
import {
  isRollingUpdateRequested,
  podsToRestart,
  rollingUpdatePatch,
} from '../../utils/clusterActions';
import { getErrorMessage } from '../../utils/errors';
import { ConfirmDialog } from '../ConfirmDialog';
import { PausedWarning } from '../kafkas/Reconciliation';
import type { ToastMessage } from '../Toast';

export type Pod = InstanceType<typeof K8s.ResourceClasses.Pod>;

/** Label the operator puts on the pods of a node pool. */
const POOL_LABEL = 'strimzi.io/pool-name';

/** Pods of the pool, read from the pool's own cluster and namespace. */
export function usePoolPods(pool: KafkaNodePool) {
  return K8s.ResourceClasses.Pod.useList({
    cluster: pool.cluster,
    namespace: pool.metadata.namespace,
    labelSelector: `${POOL_LABEL}=${pool.metadata.name}`,
  });
}

const pods = (count: number) => `${count} ${count === 1 ? 'pod' : 'pods'}`;

const RESTART_NOTE = 'The operator acts at its next reconciliation, every two minutes by default.';
const AVAILABILITY_NOTE = 'Topics stay available only if they have replicas on other nodes.';

export interface RestartPoolButtonProps {
  pool: KafkaNodePool;
  /** The pool's pods, or null while they load. */
  pods: Pod[] | null;
  onDone: (toast: ToastMessage) => void;
}

/**
 * Asks the operator for a rolling restart of every pod in a node pool.
 *
 * The annotation goes on each pod, as the Strimzi docs advise: on the pod set
 * the operator can overwrite it before acting on it. The operator removes it
 * from each pod once restarted, so the button stays disabled until then.
 * Shown only to users who may patch the pods.
 */
export function RestartPoolButton({ pool, pods: all, onDone }: RestartPoolButtonProps) {
  const [confirming, setConfirming] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  if (!all || all.length === 0) return null;

  const pending = podsToRestart(all);
  const name = pool.metadata.name;

  const restart = async () => {
    setConfirming(false);
    setSending(true);
    const results = await Promise.allSettled(pending.map(pod => pod.patch(rollingUpdatePatch())));
    setSending(false);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed.length === 0) {
      onDone({
        message: `Restart of ${pods(pending.length)} of node pool "${name}" requested`,
        type: 'success',
      });
    } else {
      onDone({
        message:
          `Restart requested for ${pending.length - failed.length} of ` +
          `${pods(pending.length)}: ${getErrorMessage(failed[0].reason)}`,
        type: 'error',
      });
    }
  };

  return (
    <AuthVisible item={all[0]} authVerb="patch">
      <Button
        size="small"
        variant="outlined"
        disabled={pending.length === 0 || sending}
        onClick={() => setConfirming(true)}
      >
        {pending.length === 0 ? 'Restart requested' : 'Restart pods'}
      </Button>
      <ConfirmDialog
        open={confirming}
        title="Restart node pool"
        confirmLabel="Restart"
        confirmColor="warning"
        onConfirm={restart}
        onCancel={() => setConfirming(false)}
        notice={
          <PausedWarning
            kafkaName={pool.kafkaClusterName}
            namespace={pool.metadata.namespace}
            cluster={pool.cluster}
          />
        }
      >
        Restart the {pods(pending.length)} of node pool <strong>{name}</strong>, one at a time?{' '}
        {RESTART_NOTE} {AVAILABILITY_NOTE}
      </ConfirmDialog>
    </AuthVisible>
  );
}

/** Loads the pool's pods for the restart button in the page header. */
export function RestartPoolAction({
  pool,
  onDone,
}: {
  pool: KafkaNodePool;
  onDone: (toast: ToastMessage) => void;
}) {
  const [all] = usePoolPods(pool);
  return <RestartPoolButton pool={pool} pods={all} onDone={onDone} />;
}

export interface RestartPodButtonProps {
  pod: Pod;
  /** Kafka cluster of the pod, to warn while its reconciliation is paused. */
  kafkaName: string;
  onDone: (toast: ToastMessage) => void;
}

/** Asks the operator to restart one pod. Shown only to users who may patch it. */
export function RestartPodButton({ pod, kafkaName, onDone }: RestartPodButtonProps) {
  const [confirming, setConfirming] = React.useState(false);
  const requested = isRollingUpdateRequested(pod);
  const name = pod.metadata.name;

  const restart = async () => {
    setConfirming(false);
    try {
      await pod.patch(rollingUpdatePatch());
      onDone({ message: `Restart of pod "${name}" requested`, type: 'success' });
    } catch (err: unknown) {
      onDone({ message: getErrorMessage(err), type: 'error' });
    }
  };

  return (
    <AuthVisible item={pod} authVerb="patch">
      <Button
        size="small"
        variant="outlined"
        disabled={requested}
        onClick={() => setConfirming(true)}
        aria-label={`Restart ${name}`}
      >
        {requested ? 'Restart requested' : 'Restart'}
      </Button>
      <ConfirmDialog
        open={confirming}
        title="Restart pod"
        confirmLabel="Restart"
        confirmColor="warning"
        onConfirm={restart}
        onCancel={() => setConfirming(false)}
        notice={
          <PausedWarning
            kafkaName={kafkaName}
            namespace={pod.metadata.namespace}
            cluster={pod.cluster}
          />
        }
      >
        Restart pod <strong>{name}</strong>? {RESTART_NOTE} {AVAILABILITY_NOTE}
      </ConfirmDialog>
    </AuthVisible>
  );
}
