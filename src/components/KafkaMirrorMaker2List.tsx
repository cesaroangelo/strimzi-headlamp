import React from 'react';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaMirrorMaker2 } from '../resources/kafkaMirrorMaker2';
import {
  formatConnectorSummary,
  mirrorMakerSources,
  summariseConnectors,
} from '../utils/mirrorMaker2';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { statusColumn } from './columns';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { FailedChip } from './connectors/StateChips';
import { MirrorClusterLinks } from './mirrormaker2s/ClusterLinks';

/**
 * List of KafkaMirrorMaker2 resources. Read-only: a MirrorMaker 2 spec has
 * many fields per cluster and mirror, best kept in YAML.
 */
export function KafkaMirrorMaker2List() {
  const { ready, installed } = useStrimziInstalled();

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const columns: (ColumnType | ResourceTableColumn<KafkaMirrorMaker2>)[] = [
    'name',
    'namespace',
    'cluster',
    statusColumn(),
    {
      id: 'reads-from',
      label: 'Reads from',
      getValue: (item: KafkaMirrorMaker2) => item.sourceAliases.join(', ') || '-',
      render: (item: KafkaMirrorMaker2) => (
        <MirrorClusterLinks mirrorMaker={item} clusters={mirrorMakerSources(item.mirrors)} />
      ),
    },
    {
      id: 'writes-to',
      label: 'Writes to',
      getValue: (item: KafkaMirrorMaker2) => item.target?.alias || '-',
      render: (item: KafkaMirrorMaker2) => (
        <MirrorClusterLinks mirrorMaker={item} clusters={[item.target]} />
      ),
    },
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: KafkaMirrorMaker2) => item.replicas,
    },
    {
      id: 'connectors',
      label: 'Connectors',
      getValue: (item: KafkaMirrorMaker2) =>
        formatConnectorSummary(summariseConnectors(item.connectors)),
      render: (item: KafkaMirrorMaker2) => {
        const summary = summariseConnectors(item.connectors);
        if (summary.total === 0) return '-';
        return (
          <>
            {summary.running}/{summary.total} running <FailedChip count={summary.failed} />
          </>
        );
      },
    },
    'age',
  ];

  return (
    <ResourceListView
      id="strimzi-mirrormaker2s"
      title="Kafka MirrorMaker 2"
      resourceClass={KafkaMirrorMaker2}
      columns={columns}
    />
  );
}
