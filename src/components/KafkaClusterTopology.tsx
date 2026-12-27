import React from 'react';
import { Alert } from '@mui/material';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { CLUSTER_LABEL, Kafka, KafkaNodePool, StrimziPodSet } from '../resources';
import { useTopologyTheme } from '../hooks/useTopologyTheme';
import { asSentence, getErrorMessage } from '../utils/errors';
import { layoutTopology, limitEditing, type EditTarget } from '../utils/topologyLayout';
import { useAuthorizations } from './Authorized';
import { CANVAS_HEIGHT, TopologyCanvas } from './topology/TopologyCanvas';

/** A resource the user can edit from the topology. */
export type EditableResource = Kafka | KafkaNodePool;

interface TopologyProps {
  kafka: Kafka;
  /** Called when the user clicks the Kafka cluster or a node pool. */
  onEditResource?: (resource: EditableResource) => void;
}

/** A failed request, or null. 404 means the resource type is not installed. */
type ListError = { status?: number; message?: string } | null;

function describeListError(what: string, error: ListError): string | null {
  if (!error || error.status === 404) return null;
  if (error.status === 403) return `You may not list ${what} in this namespace.`;
  return `Could not load ${what}: ${getErrorMessage(error)}`;
}

function Loading() {
  const theme = useTopologyTheme();
  return (
    <div
      style={{
        width: '100%',
        height: CANVAS_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.canvasBackground,
        fontFamily: theme.typography.fontFamily,
        fontSize: theme.typography.fontSize.large,
        fontWeight: theme.typography.fontWeight.bold,
        color: theme.colors.nodeTextSecondary,
      }}
    >
      Loading topology...
    </div>
  );
}

/**
 * Live topology of a Kafka cluster: its node pools, pod sets and pods.
 *
 * Everything is read from the Kafka cluster's own Kubernetes cluster and
 * namespace, so a user with access to one namespace still gets a topology.
 * The lists are watched, so the graph follows the cluster. Only the Kafka
 * cluster and its node pools can be edited, by a user who may update them:
 * the operator owns the pod sets and overwrites any change to them.
 */
export function KafkaClusterTopology({ kafka: openedKafka, onEditResource }: TopologyProps) {
  // The caller passes the object as it was when the user opened the
  // topology. Follow the live one, so the status stays current and the
  // editor never starts from an old version of the resource.
  const [liveKafka] = Kafka.useGet(openedKafka.metadata.name, openedKafka.metadata.namespace, {
    cluster: openedKafka.cluster,
  });
  const kafka = liveKafka ?? openedKafka;

  const query = {
    cluster: kafka.cluster,
    namespace: kafka.metadata.namespace,
    labelSelector: `${CLUSTER_LABEL}=${kafka.metadata.name}`,
  };
  const [pools, poolsError] = KafkaNodePool.useList(query);
  const [podSets, podSetsError] = StrimziPodSet.useList(query);
  const [pods, podsError] = K8s.ResourceClasses.Pod.useList(query);

  const loading = (!pools && !poolsError) || (!podSets && !podSetsError) || (!pods && !podsError);
  const errors = [
    describeListError('node pools', poolsError),
    describeListError('pod sets', podSetsError),
    describeListError('pods', podsError),
  ].filter((message): message is string => message !== null);

  const editables = React.useMemo(
    (): EditableResource[] => (onEditResource ? [kafka, ...(pools ?? [])] : []),
    [onEditResource, kafka, pools]
  );
  const mayEdit = useAuthorizations(editables, 'update');

  const layout = React.useMemo(
    () =>
      layoutTopology({
        kafka: kafka.jsonData,
        nodePools: (pools ?? []).map(pool => pool.jsonData),
        podSets: (podSets ?? []).map(set => set.jsonData),
        pods: (pods ?? []).map(pod => pod.jsonData),
      }),
    [kafka, pools, podSets, pods]
  );

  const resourceOf = React.useCallback(
    (target: EditTarget) =>
      target.kind === 'Kafka' ? kafka : pools?.find(pool => pool.metadata.name === target.name),
    [kafka, pools]
  );

  const shown = React.useMemo(() => {
    const allowed = new Set<EditableResource | undefined>(editables.filter((_, i) => mayEdit[i]));
    return limitEditing(layout, target => allowed.has(resourceOf(target)));
  }, [layout, editables, mayEdit, resourceOf]);

  const edit = (target: EditTarget) => {
    const resource = resourceOf(target);
    if (resource) onEditResource?.(resource);
  };

  if (loading) return <Loading />;

  return (
    <TopologyCanvas layout={shown} onEdit={onEditResource ? edit : undefined}>
      {errors.map(message => (
        <Alert key={message} severity="warning" sx={{ borderRadius: 0 }}>
          {asSentence(message)} The topology may be incomplete.
        </Alert>
      ))}
    </TopologyCanvas>
  );
}
