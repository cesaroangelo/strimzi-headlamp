import React from 'react';
import { TextField } from '@mui/material';
import {
  clusterNamesInNamespace,
  clusterNamespaces,
  kubernetesClusters,
  pickKafkaTarget,
  type KafkaClusterRef,
  type KafkaTarget,
} from '../utils/clusters';

export interface KafkaTargetFieldsProps {
  /** Kafka clusters the user can pick from. */
  kafkaClusters: KafkaClusterRef[];
  value: KafkaTarget;
  onChange: (target: KafkaTarget) => void;
  /** Shows the values without letting the user change them. */
  readOnly?: boolean;
  errors?: Partial<Record<keyof KafkaTarget, string>>;
}

/**
 * Fields that say where a topic or user goes: the Kubernetes cluster (only
 * when several are in view), the namespace, and the Kafka cluster. Changing
 * one resets the fields that depend on it to their first valid option.
 */
export function KafkaTargetFields({
  kafkaClusters,
  value,
  onChange,
  readOnly = false,
  errors = {},
}: KafkaTargetFieldsProps) {
  const k8sClusters = kubernetesClusters(kafkaClusters);
  const namespaces = clusterNamespaces(kafkaClusters, value.k8sCluster);
  const clusterNames = clusterNamesInNamespace(kafkaClusters, value.namespace, value.k8sCluster);

  const change = (part: Partial<KafkaTarget>) =>
    onChange(pickKafkaTarget(kafkaClusters, { ...value, ...part }));

  // The Kafka clusters can load, or change, after the form was filled. A
  // select then shows its first option while the form still holds a value
  // that is not on the list. Move the form to what the selects show.
  const valid = pickKafkaTarget(kafkaClusters, value);
  const stale =
    !readOnly &&
    (valid.k8sCluster !== value.k8sCluster ||
      valid.namespace !== value.namespace ||
      valid.cluster !== value.cluster);
  React.useEffect(() => {
    if (stale) {
      onChange({
        k8sCluster: valid.k8sCluster,
        namespace: valid.namespace,
        cluster: valid.cluster,
      });
    }
  }, [stale, valid.k8sCluster, valid.namespace, valid.cluster, onChange]);

  if (readOnly) {
    return (
      <>
        <TextField label="Namespace" value={value.namespace} disabled fullWidth margin="dense" />
        <TextField label="Kafka cluster" value={value.cluster} disabled fullWidth margin="dense" />
      </>
    );
  }

  return (
    <>
      {k8sClusters.length > 1 && (
        <TextField
          select
          SelectProps={{ native: true }}
          label="Kubernetes cluster"
          value={value.k8sCluster}
          onChange={e => change({ k8sCluster: e.target.value })}
          fullWidth
          margin="dense"
        >
          {k8sClusters.map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </TextField>
      )}
      <TextField
        select
        SelectProps={{ native: true }}
        label="Namespace"
        value={value.namespace}
        onChange={e => change({ namespace: e.target.value })}
        error={Boolean(errors.namespace)}
        helperText={namespaces.length === 0 ? 'No namespace has a Kafka cluster' : errors.namespace}
        fullWidth
        margin="dense"
      >
        {namespaces.length === 0 && <option value="" />}
        {namespaces.map(ns => (
          <option key={ns} value={ns}>
            {ns}
          </option>
        ))}
      </TextField>
      <TextField
        select
        SelectProps={{ native: true }}
        label="Kafka cluster"
        value={value.cluster}
        onChange={e => change({ cluster: e.target.value })}
        error={Boolean(errors.cluster)}
        helperText={errors.cluster}
        fullWidth
        margin="dense"
      >
        {clusterNames.length === 0 && <option value="" />}
        {clusterNames.map(name => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </TextField>
    </>
  );
}
