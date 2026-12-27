import React from 'react';
import { Button } from '@mui/material';
import {
  ConditionsSection,
  DetailsGrid,
  Link,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { CLUSTER_LABEL, Kafka, KafkaNodePool } from '../../resources';
import { getErrorMessage } from '../../utils/errors';
import { ActionButtons } from '../ActionButtons';
import { KafkaTopologyModal } from '../KafkaTopologyModal';
import { ReadyStatus } from '../ReadyChip';
import { Toast, ToastMessage } from '../Toast';
import { ClientsSection } from './Clients';
import { PauseButton } from './Reconciliation';

/** Node pools of one Kafka cluster, read from its own cluster and namespace. */
function useKafkaNodePools(kafka: Kafka) {
  return KafkaNodePool.useList({
    cluster: kafka.cluster,
    namespace: kafka.metadata.namespace,
    labelSelector: `${CLUSTER_LABEL}=${kafka.metadata.name}`,
  });
}

function KafkaReplicas({ kafka }: { kafka: Kafka }) {
  const [pools] = useKafkaNodePools(kafka);
  return <>{kafka.replicasDisplay((pools ?? []).map(pool => pool.jsonData))}</>;
}

function NodePoolsSection({ kafka }: { kafka: Kafka }) {
  const [pools, error] = useKafkaNodePools(kafka);
  return (
    <SectionBox title="Node pools">
      <SimpleTable
        columns={[
          {
            label: 'Name',
            getter: (pool: KafkaNodePool) => <Link kubeObject={pool}>{pool.metadata.name}</Link>,
          },
          { label: 'Roles', getter: (pool: KafkaNodePool) => pool.roles.join(', ') || '-' },
          { label: 'Replicas', getter: (pool: KafkaNodePool) => pool.replicas },
          { label: 'Storage', getter: (pool: KafkaNodePool) => pool.storageDisplay },
          {
            label: 'Node IDs',
            getter: (pool: KafkaNodePool) => pool.nodeIds.join(', ') || '-',
          },
        ]}
        data={pools}
        errorMessage={error ? `Could not load node pools: ${getErrorMessage(error)}` : null}
        emptyMessage="This cluster has no node pools."
      />
    </SectionBox>
  );
}

function ListenersSection({ kafka }: { kafka: Kafka }) {
  return (
    <SectionBox title="Listeners">
      <SimpleTable
        columns={[
          { label: 'Name', getter: listener => listener.name ?? listener.type ?? '-' },
          { label: 'Bootstrap servers', getter: listener => listener.bootstrapServers ?? '-' },
        ]}
        data={kafka.status?.listeners ?? []}
        emptyMessage="The operator has not reported any listener address yet."
      />
    </SectionBox>
  );
}

export function KafkaDetail(props: { namespace?: string; name?: string; cluster?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [topology, setTopology] = React.useState<Kafka | null>(null);

  return (
    <>
      <DetailsGrid
        resourceType={Kafka}
        name={name}
        namespace={namespace}
        cluster={props.cluster}
        withEvents
        actions={item =>
          item
            ? [
                <ActionButtons key="actions">
                  <Button size="small" variant="outlined" onClick={() => setTopology(item)}>
                    Topology
                  </Button>
                  <PauseButton kafka={item} onDone={setToast} />
                </ActionButtons>,
              ]
            : []
        }
        extraInfo={item =>
          item
            ? [
                { name: 'Mode', value: item.clusterMode },
                { name: 'Kafka version', value: item.kafkaVersion },
                { name: 'Replicas', value: <KafkaReplicas kafka={item} /> },
                {
                  name: 'Status',
                  value: <ReadyStatus resource={item.jsonData} />,
                },
              ]
            : []
        }
        extraSections={item =>
          item
            ? [
                { id: 'node-pools', section: <NodePoolsSection kafka={item} /> },
                { id: 'listeners', section: <ListenersSection kafka={item} /> },
                { id: 'clients', section: <ClientsSection kafka={item} /> },
                {
                  id: 'conditions',
                  section: <ConditionsSection resource={item?.jsonData} />,
                },
              ]
            : []
        }
      />
      <KafkaTopologyModal kafka={topology} onClose={() => setTopology(null)} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
