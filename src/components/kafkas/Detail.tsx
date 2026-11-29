import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { CLUSTER_LABEL, Kafka, KafkaNodePool } from '../../resources';
import { getErrorMessage } from '../../utils/errors';
import { ReadyChip } from '../ReadyChip';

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
          { label: 'Name', getter: (pool: KafkaNodePool) => pool.metadata.name },
          { label: 'Roles', getter: (pool: KafkaNodePool) => pool.spec?.roles?.join(', ') || '-' },
          { label: 'Replicas', getter: (pool: KafkaNodePool) => pool.spec?.replicas ?? '-' },
          {
            label: 'Storage',
            getter: (pool: KafkaNodePool) =>
              [pool.spec?.storage?.type, pool.spec?.storage?.size].filter(Boolean).join(' ') || '-',
          },
          {
            label: 'Node IDs',
            getter: (pool: KafkaNodePool) => pool.status?.nodeIds?.join(', ') || '-',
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

export function KafkaDetail(props: { namespace?: string; name?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={Kafka}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={item =>
        item
          ? [
              { name: 'Mode', value: item.clusterMode },
              { name: 'Kafka Version', value: item.kafkaVersion },
              { name: 'Replicas', value: <KafkaReplicas kafka={item} /> },
              { name: 'Status', value: <ReadyChip status={item.readyStatus} /> },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              { id: 'node-pools', section: <NodePoolsSection kafka={item} /> },
              { id: 'listeners', section: <ListenersSection kafka={item} /> },
              {
                id: 'conditions',
                section: <ConditionsSection resource={item?.jsonData} />,
              },
            ]
          : []
      }
    />
  );
}
