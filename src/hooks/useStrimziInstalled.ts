import React from 'react';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  combinePresence,
  getStrimziPresence,
  resolveStrimziPresence,
  type StrimziPresence,
} from '../utils/strimziInstalled';

function useCurrentClusterAsList(): string[] {
  const cluster = K8s.useCluster();
  return React.useMemo(() => (cluster ? [cluster] : []), [cluster]);
}

/**
 * Clusters the user is looking at. Newer Headlamp versions can show several
 * clusters at once; older ones only have the current cluster. The choice is
 * made once, at load time, so the hook order never changes.
 */
const useViewedClusters: () => string[] =
  typeof K8s.useSelectedClusters === 'function' ? K8s.useSelectedClusters : useCurrentClusterAsList;

/**
 * Tells whether Strimzi is installed on the clusters being viewed, and
 * checks again when the user switches cluster.
 */
export function useStrimziInstalled(): StrimziPresence {
  const clusters = useViewedClusters();
  // A cluster name can hold any character, so no separator is safe to join on.
  const key = JSON.stringify(clusters);
  const [, setVersion] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    const names: string[] = JSON.parse(key);
    Promise.all(names.map(resolveStrimziPresence)).then(() => {
      if (!cancelled) setVersion(v => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return combinePresence(clusters.map(getStrimziPresence));
}
