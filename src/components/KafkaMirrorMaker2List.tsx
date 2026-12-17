import React from 'react';
import { Chip } from '@mui/material';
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
import { readyChipProps } from '../utils/readyChip';
import { useStrimziInstalled } from '../hooks/useStrimziInstalled';
import { ReadyChip } from './ReadyChip';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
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
            {summary.running}/{summary.total} running
            {summary.failed > 0 && (
              <Chip
                label={`${summary.failed} failed`}
                size="small"
                color="error"
                variant="outlined"
                sx={{ borderRadius: '4px', ml: 0.5 }}
              />
            )}
          </>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaMirrorMaker2) =>
        readyChipProps(item.readyStatus, item.reconciliationPaused).label,
      render: (item: KafkaMirrorMaker2) => (
        <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />
      ),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="Kafka MirrorMaker 2"
      resourceClass={KafkaMirrorMaker2}
      columns={columns}
    />
  );
}
