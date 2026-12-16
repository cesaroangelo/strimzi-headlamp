import React from 'react';
import type { KafkaMirrorMaker2 } from '../../resources/kafkaMirrorMaker2';
import { describeMirrorCluster, type MirrorCluster } from '../../utils/mirrorMaker2';
import { KafkaClusterLink } from '../KafkaClusterLink';

/**
 * Links to the Kafka clusters MirrorMaker 2 names, separated by commas. A
 * cluster that is not a Strimzi Kafka cluster in view shows its alias, and
 * with `withServers` its bootstrap servers.
 */
export function MirrorClusterLinks({
  mirrorMaker,
  clusters,
  withServers = false,
}: {
  mirrorMaker: KafkaMirrorMaker2;
  clusters: Array<MirrorCluster | undefined>;
  withServers?: boolean;
}) {
  const known = clusters.filter((c): c is MirrorCluster => c !== undefined);
  if (known.length === 0) return <>-</>;
  return (
    <>
      {known.map((cluster, i) => (
        <React.Fragment key={cluster.alias}>
          {i > 0 && ', '}
          <KafkaClusterLink
            client={mirrorMaker}
            servers={cluster.bootstrapServers}
            fallback={withServers ? describeMirrorCluster(cluster) : cluster.alias}
          />
        </React.Fragment>
      ))}
    </>
  );
}
