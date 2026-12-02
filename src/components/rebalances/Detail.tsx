import React from 'react';
import { Alert } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaRebalance } from '../../resources/kafkaRebalance';
import { getErrorMessage } from '../../utils/errors';
import { isAutoApproved, proposalRows, stateCondition, timeAgo } from '../../utils/rebalance';
import { Toast, ToastMessage } from '../Toast';
import { RebalanceActions } from './RebalanceActions';
import { StateChip } from './StateChip';

/** The operator's message when the rebalance failed, such as a missing Cruise Control. */
function ErrorSection({ rebalance }: { rebalance: KafkaRebalance }) {
  const condition = stateCondition(rebalance.jsonData);
  if (rebalance.state !== 'NotReady' || !condition?.message) return null;
  return (
    <SectionBox title="Error">
      <Alert severity="error">{condition.message} Fix the cause, then refresh the rebalance.</Alert>
    </SectionBox>
  );
}

function ProposalSection({ rebalance }: { rebalance: KafkaRebalance }) {
  const rows = proposalRows(rebalance.status.optimizationResult);
  const age =
    rebalance.state === 'ProposalReady'
      ? timeAgo(stateCondition(rebalance.jsonData)?.lastTransitionTime)
      : undefined;
  return (
    <SectionBox title="Proposal">
      {rows.length === 0 ? (
        <NameValueTable rows={[{ name: 'Proposal', value: 'None yet' }]} />
      ) : (
        <NameValueTable rows={age ? [{ name: 'Made', value: age }, ...rows] : rows} />
      )}
    </SectionBox>
  );
}

/**
 * Progress of a running rebalance. The operator writes it to a ConfigMap,
 * which needs its own read permission.
 */
function ProgressSection({ rebalance }: { rebalance: KafkaRebalance }) {
  const name = rebalance.status.progress?.rebalanceProgressConfigMap;
  if (rebalance.state !== 'Rebalancing' || !name) return null;
  return <ProgressOf rebalance={rebalance} configMap={name} />;
}

function ProgressOf({ rebalance, configMap }: { rebalance: KafkaRebalance; configMap: string }) {
  const [map, error] = K8s.ResourceClasses.ConfigMap.useGet(
    configMap,
    rebalance.metadata.namespace,
    { cluster: rebalance.cluster }
  );
  const data = (map?.jsonData as { data?: Record<string, string> } | undefined)?.data ?? {};
  const percent = data.completedByteMovementPercentage;
  const minutes = data.estimatedTimeToCompletionInMinutes;
  return (
    <SectionBox title="Progress">
      {error ? (
        <Alert severity="info">Progress is not available: {getErrorMessage(error)}</Alert>
      ) : (
        <NameValueTable
          rows={[
            { name: 'Data moved', value: percent !== undefined ? `${percent}%` : '-' },
            { name: 'Time left', value: minutes !== undefined ? `About ${minutes} minutes` : '-' },
          ]}
        />
      )}
    </SectionBox>
  );
}

export function KafkaRebalanceDetail(props: {
  namespace?: string;
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;
  const [toast, setToast] = React.useState<ToastMessage | null>(null);

  return (
    <>
      <DetailsGrid
        resourceType={KafkaRebalance}
        name={name}
        namespace={namespace}
        cluster={props.cluster}
        withEvents
        actions={item =>
          item ? [<RebalanceActions key="actions" rebalance={item} onDone={setToast} />] : []
        }
        extraInfo={item =>
          item
            ? [
                { name: 'Kafka cluster', value: item.kafkaClusterName || '-' },
                { name: 'Mode', value: item.mode },
                {
                  name: 'Brokers',
                  value: item.brokers.join(', ') || '-',
                  hide: item.mode === 'full',
                },
                {
                  name: 'Goals',
                  value:
                    item.spec.goals?.join(', ') || 'The defaults of the cluster’s Cruise Control',
                },
                { name: 'Skip hard goal check', value: 'Yes', hide: !item.spec.skipHardGoalCheck },
                { name: 'Approval', value: isAutoApproved(item.jsonData) ? 'Automatic' : 'Manual' },
                {
                  name: 'State',
                  value: <StateChip state={item.state} template={item.isTemplate} />,
                },
                {
                  name: 'Pending request',
                  value: item.pendingAction ?? '',
                  hide: item.pendingAction === undefined,
                },
              ]
            : []
        }
        extraSections={item =>
          item
            ? [
                { id: 'error', section: <ErrorSection rebalance={item} /> },
                { id: 'progress', section: <ProgressSection rebalance={item} /> },
                { id: 'proposal', section: <ProposalSection rebalance={item} /> },
                { id: 'conditions', section: <ConditionsSection resource={item?.jsonData} /> },
              ]
            : []
        }
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
