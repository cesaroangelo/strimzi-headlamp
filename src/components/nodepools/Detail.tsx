import React from 'react';
import { Button } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  AuthVisible,
  ConditionsSection,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaNodePool } from '../../resources/kafkaNodePool';
import { getErrorMessage } from '../../utils/errors';
import { Toast, ToastMessage } from '../Toast';
import { ScaleDialog } from './ScaleDialog';

/** Label the operator puts on the pods of a node pool. */
const POOL_LABEL = 'strimzi.io/pool-name';

type Pod = InstanceType<typeof K8s.ResourceClasses.Pod>;

function ResourcesSection({ pool }: { pool: KafkaNodePool }) {
  const resources = pool.spec?.resources;
  if (!resources) return null;
  const format = (values?: Record<string, string>) =>
    Object.entries(values ?? {})
      .map(([key, value]) => `${key}: ${value}`)
      .join(', ') || '-';
  return (
    <SectionBox title="Resources">
      <NameValueTable
        rows={[
          { name: 'Requests', value: format(resources.requests) },
          { name: 'Limits', value: format(resources.limits) },
        ]}
      />
    </SectionBox>
  );
}

/** Pods of the pool, read from the pool's own cluster and namespace. */
function PodsSection({ pool }: { pool: KafkaNodePool }) {
  const [pods, error] = K8s.ResourceClasses.Pod.useList({
    cluster: pool.cluster,
    namespace: pool.metadata.namespace,
    labelSelector: `${POOL_LABEL}=${pool.metadata.name}`,
  });
  return (
    <SectionBox title="Pods">
      <SimpleTable
        columns={[
          {
            label: 'Name',
            getter: (pod: Pod) => <Link kubeObject={pod}>{pod.metadata.name}</Link>,
          },
          { label: 'Phase', getter: (pod: Pod) => pod.status?.phase ?? '-' },
          { label: 'Node', getter: (pod: Pod) => pod.spec?.nodeName ?? '-' },
          { label: 'IP', getter: (pod: Pod) => pod.status?.podIP ?? '-' },
        ]}
        data={pods}
        errorMessage={error ? `Could not load pods: ${getErrorMessage(error)}` : null}
        emptyMessage="This pool has no pods."
      />
    </SectionBox>
  );
}

/** Detail page of a KafkaNodePool, with a scale action. */
export function KafkaNodePoolDetail(props: {
  namespace?: string;
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [scaling, setScaling] = React.useState<KafkaNodePool | null>(null);

  return (
    <>
      <DetailsGrid
        resourceType={KafkaNodePool}
        name={name}
        namespace={namespace}
        cluster={props.cluster}
        withEvents
        actions={item =>
          item
            ? [
                <AuthVisible key="scale" item={item} authVerb="patch">
                  <Button size="small" variant="outlined" onClick={() => setScaling(item)}>
                    Scale
                  </Button>
                </AuthVisible>,
              ]
            : []
        }
        extraInfo={item =>
          item
            ? [
                { name: 'Kafka cluster', value: item.kafkaClusterName || '-' },
                { name: 'Roles', value: item.roles.join(', ') || '-' },
                { name: 'Replicas', value: item.replicas },
                { name: 'Storage', value: item.storageDisplay },
                { name: 'Node IDs', value: item.nodeIds.join(', ') || '-' },
              ]
            : []
        }
        extraSections={item =>
          item
            ? [
                { id: 'resources', section: <ResourcesSection pool={item} /> },
                { id: 'pods', section: <PodsSection pool={item} /> },
                {
                  id: 'conditions',
                  section: <ConditionsSection resource={item?.jsonData} />,
                },
              ]
            : []
        }
      />
      <ScaleDialog pool={scaling} onClose={() => setScaling(null)} onDone={setToast} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
