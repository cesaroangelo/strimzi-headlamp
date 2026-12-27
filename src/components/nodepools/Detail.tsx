import React from 'react';
import { Button } from '@mui/material';
import {
  ConditionsSection,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { Kafka } from '../../resources/kafka';
import { KafkaNodePool } from '../../resources/kafkaNodePool';
import { getErrorMessage } from '../../utils/errors';
import { Toast, ToastMessage } from '../Toast';
import { RestartPodButton, RestartPoolAction, usePoolPods, type Pod } from './RestartPods';
import { ScaleDialog } from './ScaleDialog';
import { ActionButtons } from '../ActionButtons';
import { Authorized } from '../Authorized';
import { ResourceNameLink } from '../ResourceNameLink';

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

function PodsSection({
  pool,
  onDone,
}: {
  pool: KafkaNodePool;
  onDone: (toast: ToastMessage) => void;
}) {
  const [pods, error] = usePoolPods(pool);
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
          {
            label: 'Actions',
            getter: (pod: Pod) => (
              <RestartPodButton pod={pod} kafkaName={pool.kafkaClusterName} onDone={onDone} />
            ),
          },
        ]}
        data={pods}
        errorMessage={error ? `Could not load pods: ${getErrorMessage(error)}` : null}
        emptyMessage="This pool has no pods."
      />
    </SectionBox>
  );
}

/** Detail page of a KafkaNodePool, with scale and restart actions. */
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
                <ActionButtons key="actions">
                  <Authorized item={item} authVerb="patch">
                    <Button size="small" variant="outlined" onClick={() => setScaling(item)}>
                      Scale
                    </Button>
                  </Authorized>
                  <RestartPoolAction pool={item} onDone={setToast} />
                </ActionButtons>,
              ]
            : []
        }
        extraInfo={item =>
          item
            ? [
                {
                  name: 'Kafka cluster',
                  value: <ResourceNameLink to={Kafka} name={item.kafkaClusterName} from={item} />,
                },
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
                { id: 'pods', section: <PodsSection pool={item} onDone={setToast} /> },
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
