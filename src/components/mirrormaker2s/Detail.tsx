import React from 'react';
import { Button } from '@mui/material';
import {
  ConditionsSection,
  DetailsGrid,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaMirrorMaker2 } from '../../resources/kafkaMirrorMaker2';
import { countFailedTasks } from '../../utils/connectorActions';
import { mirrorMakerSources, type Mirror, type MirrorConnector } from '../../utils/mirrorMaker2';
import { ReadyStatus } from '../ReadyChip';
import { MirrorClusterLinks } from './ClusterLinks';
import { RuntimeStateChip } from '../connectors/StateChips';
import { TraceDialog, type TraceTarget } from '../connectors/TasksSection';

/** What a pattern left out means: Kafka's own default, every topic or group. */
const ALL = '.* (default)';

function MirrorsSection({ mirrorMaker }: { mirrorMaker: KafkaMirrorMaker2 }) {
  const link = (cluster: Mirror['source']) => (
    <MirrorClusterLinks mirrorMaker={mirrorMaker} clusters={[cluster]} withServers />
  );
  return (
    <SectionBox title="Mirrors">
      <SimpleTable
        columns={[
          { label: 'Reads from', getter: (m: Mirror) => link(m.source) },
          { label: 'Source alias', getter: (m: Mirror) => m.source?.alias || '-' },
          { label: 'Writes to', getter: (m: Mirror) => link(m.target) },
          { label: 'Topics', getter: (m: Mirror) => m.topics || ALL },
          { label: 'Excluded topics', getter: (m: Mirror) => m.excludedTopics || '-' },
          { label: 'Groups', getter: (m: Mirror) => m.groups || ALL },
          { label: 'Excluded groups', getter: (m: Mirror) => m.excludedGroups || '-' },
          {
            label: 'Connectors',
            getter: (m: Mirror) =>
              m.connectors.map(c => `${c.name} (${c.state})`).join(', ') || '-',
          },
        ]}
        data={mirrorMaker.mirrors}
        emptyMessage="This MirrorMaker 2 has no mirrors."
      />
    </SectionBox>
  );
}

/** The errors of a connector and of its failed tasks, in one text. */
function errorsOf(connector: MirrorConnector): string {
  const parts = connector.trace ? [`Connector:\n${connector.trace}`] : [];
  for (const task of connector.tasks) {
    if (task.trace) parts.push(`Task ${task.id ?? '?'}:\n${task.trace}`);
  }
  return parts.join('\n\n');
}

function ConnectorsSection({ connectors }: { connectors: MirrorConnector[] }) {
  const [trace, setTrace] = React.useState<TraceTarget | null>(null);
  return (
    <SectionBox title="Connectors">
      <SimpleTable
        columns={[
          { label: 'Name', getter: (c: MirrorConnector) => c.name || '-' },
          { label: 'State', getter: (c: MirrorConnector) => <RuntimeStateChip state={c.state} /> },
          {
            label: 'Tasks',
            getter: (c: MirrorConnector) => {
              const failed = countFailedTasks(c.tasks);
              return failed > 0 ? `${c.tasks.length} (${failed} failed)` : c.tasks.length;
            },
          },
          { label: 'Automatic restarts', getter: (c: MirrorConnector) => c.autoRestarts ?? 0 },
          {
            label: 'Error',
            getter: (c: MirrorConnector) => {
              const text = errorsOf(c);
              return text ? (
                <Button
                  size="small"
                  color="error"
                  onClick={() => setTrace({ title: `Errors of ${c.name}`, trace: text })}
                  aria-label={`Show errors of ${c.name}`}
                >
                  Show error
                </Button>
              ) : (
                '-'
              );
            },
          },
        ]}
        data={connectors}
        emptyMessage="Kafka Connect has not reported any connector yet."
      />
      <TraceDialog target={trace} onClose={() => setTrace(null)} />
    </SectionBox>
  );
}

/** Detail page of a KafkaMirrorMaker2. Read-only. */
export function KafkaMirrorMaker2Detail(props: {
  namespace?: string;
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaMirrorMaker2}
      name={name}
      namespace={namespace}
      cluster={props.cluster}
      withEvents
      extraInfo={item =>
        item
          ? [
              { name: 'Version', value: item.version },
              { name: 'Replicas', value: item.replicas },
              {
                name: 'Reads from',
                value: (
                  <MirrorClusterLinks
                    mirrorMaker={item}
                    clusters={mirrorMakerSources(item.mirrors)}
                    withServers
                  />
                ),
              },
              {
                name: 'Writes to',
                value: (
                  <MirrorClusterLinks mirrorMaker={item} clusters={[item.target]} withServers />
                ),
              },
              { name: 'Connect group', value: item.groupId || '-' },
              { name: 'Connect URL', value: item.connectUrl || '-' },
              {
                name: 'Status',
                value: <ReadyStatus resource={item.jsonData} />,
              },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              { id: 'mirrors', section: <MirrorsSection mirrorMaker={item} /> },
              { id: 'connectors', section: <ConnectorsSection connectors={item.connectors} /> },
              { id: 'conditions', section: <ConditionsSection resource={item.jsonData} /> },
            ]
          : []
      }
    />
  );
}
