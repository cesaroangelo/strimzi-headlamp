import React from 'react';
import { Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { Placed } from '../utils/bootstrap';

export interface ResourceNameLinkProps {
  /** Class of the resource to link to: only its details route is used. */
  to: { detailsRoute: string };
  name: string;
  /** The resource that names it. Both are in the same cluster and namespace. */
  from: Placed;
}

/**
 * Link to a resource known only by name, such as the Kafka cluster in the
 * `strimzi.io/cluster` label of a topic.
 */
export function ResourceNameLink({ to, name, from }: ResourceNameLinkProps) {
  if (!name) return <>-</>;
  return (
    <Link
      routeName={to.detailsRoute}
      // Older Headlamp versions read the cluster here, newer ones in `activeCluster`,
      // which also keeps the other clusters in view.
      params={{ name, namespace: from.metadata.namespace, cluster: from.cluster }}
      activeCluster={from.cluster}
    >
      {name}
    </Link>
  );
}
