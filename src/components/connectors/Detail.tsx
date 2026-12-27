import React from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaConnect } from '../../resources/kafkaConnect';
import { KafkaConnector } from '../../resources/kafkaConnector';
import { connectorTypeMeaning } from '../../utils/connectorActions';
import { KafkaClusterLink } from '../KafkaClusterLink';
import { isSecretLike } from '../../utils/secretKeys';
import { ActionButtons } from '../ActionButtons';
import { ReadyStatus } from '../ReadyChip';
import { ResourceNameLink } from '../ResourceNameLink';
import { Toast, ToastMessage } from '../Toast';
import { RestartButton } from './RestartButton';
import { StateButton } from './StateButton';
import { DesiredStateChip, RuntimeStateChip } from './StateChips';
import { TasksSection, TraceDialog, type TraceTarget } from './TasksSection';

const MASK = '••••••••';

/** The Kafka cluster of the connector: the one its Connect cluster uses. */
function ConnectorKafkaCluster({ connector }: { connector: KafkaConnector }) {
  const [connect] = KafkaConnect.useGet(
    connector.connectClusterName,
    connector.metadata.namespace,
    { cluster: connector.cluster }
  );
  if (!connect) return <>-</>;
  return <KafkaClusterLink client={connect} servers={connect.bootstrapServers} />;
}

/**
 * Render one row of the connector configuration table. Entries that look
 * like they could carry a credential are masked by default and gated
 * behind a per-page confirmation; everything else is shown plainly.
 */
function ConfigValue({
  configKey,
  value,
  revealed,
  acknowledged,
  onRequestReveal,
  onHide,
}: {
  configKey: string;
  value: string;
  revealed: boolean;
  acknowledged: boolean;
  onRequestReveal: (key: string) => void;
  onHide: (key: string) => void;
}) {
  const isSecret = isSecretLike(configKey, value);

  if (!isSecret) {
    return <span>{value}</span>;
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Box
        component="span"
        sx={{
          fontFamily: revealed ? 'monospace' : 'inherit',
          overflowWrap: 'anywhere',
          flex: '1 1 auto',
        }}
      >
        {revealed ? value : MASK}
      </Box>
      <Button
        size="small"
        variant="text"
        onClick={() => (revealed ? onHide(configKey) : onRequestReveal(configKey))}
        aria-label={
          revealed
            ? `Hide value of ${configKey}`
            : `Reveal value of ${configKey}${acknowledged ? '' : ' (will prompt for confirmation)'}`
        }
        sx={{ flex: '0 0 auto' }}
      >
        {revealed ? 'Hide' : 'Show'}
      </Button>
    </Box>
  );
}

/**
 * Detail page for a `KafkaConnector` resource.
 *
 * Surfaces the connector's spec (class, tasks, desired state), the
 * Kafka Connect runtime view (`status.connectorStatus`), the connector
 * config as a name/value table (with credential-like values masked
 * behind an explicit reveal), and the standard conditions section.
 */
export function KafkaConnectorDetail(props: {
  namespace?: string;
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  const [acknowledged, setAcknowledged] = React.useState(false);
  const [revealed, setRevealed] = React.useState<Set<string>>(new Set());
  const [pendingKey, setPendingKey] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [trace, setTrace] = React.useState<TraceTarget | null>(null);

  const requestReveal = (key: string) => {
    if (acknowledged) {
      setRevealed(prev => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    } else {
      setPendingKey(key);
    }
  };

  const hideKey = (key: string) => {
    setRevealed(prev => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const confirmReveal = () => {
    if (pendingKey != null) {
      setAcknowledged(true);
      setRevealed(prev => {
        const next = new Set(prev);
        next.add(pendingKey);
        return next;
      });
    }
    setPendingKey(null);
  };

  return (
    <>
      <DetailsGrid
        resourceType={KafkaConnector}
        name={name}
        namespace={namespace}
        cluster={props.cluster}
        withEvents
        actions={item =>
          item
            ? [
                <ActionButtons key="actions">
                  <StateButton connector={item} onDone={setToast} />
                  <RestartButton connector={item} onDone={setToast} />
                </ActionButtons>,
              ]
            : []
        }
        extraInfo={item => {
          if (!item) return [];
          const connectorTrace = item.status?.connectorStatus?.connector?.trace;
          const autoRestarts = item.status?.autoRestart?.count;
          return [
            { name: 'Class', value: item.connectorClass || '-' },
            {
              name: 'Connect cluster',
              value: (
                <ResourceNameLink to={KafkaConnect} name={item.connectClusterName} from={item} />
              ),
            },
            {
              name: 'Kafka cluster',
              value: item.connectClusterName ? <ConnectorKafkaCluster connector={item} /> : '-',
            },
            { name: 'Type', value: connectorTypeMeaning(item.connectorType) },
            { name: 'Tasks max', value: item.tasksMax ?? '-' },
            { name: 'Desired state', value: <DesiredStateChip state={item.desiredState} /> },
            { name: 'Runtime state', value: <RuntimeStateChip state={item.runtimeState} /> },
            {
              name: 'Failed tasks',
              value: `${item.failedTaskCount} of ${item.tasks.length}`,
              hide: item.tasks.length === 0,
            },
            {
              name: 'Connector error',
              value: (
                <Button
                  size="small"
                  color="error"
                  onClick={() =>
                    setTrace({ title: 'Error of the connector', trace: connectorTrace ?? '' })
                  }
                >
                  Show error
                </Button>
              ),
              hide: !connectorTrace,
            },
            {
              name: 'Automatic restarts',
              value: autoRestarts ?? 0,
              hide: autoRestarts === undefined,
            },
            {
              name: 'Status',
              value: <ReadyStatus resource={item.jsonData} />,
            },
          ];
        }}
        extraSections={item =>
          item
            ? [
                {
                  id: 'config',
                  section: (
                    <SectionBox title="Connector configuration">
                      <NameValueTable
                        rows={Object.entries(item.spec?.config ?? {}).map(([key, value]) => {
                          const valueStr =
                            typeof value === 'string' ? value : JSON.stringify(value);
                          return {
                            name: key,
                            value: (
                              <ConfigValue
                                configKey={key}
                                value={valueStr}
                                revealed={revealed.has(key)}
                                acknowledged={acknowledged}
                                onRequestReveal={requestReveal}
                                onHide={hideKey}
                              />
                            ),
                          };
                        })}
                      />
                    </SectionBox>
                  ),
                },
                {
                  id: 'tasks',
                  section: <TasksSection connector={item} onDone={setToast} />,
                },
                {
                  id: 'topics',
                  section: (
                    <SectionBox title="Topics">
                      <NameValueTable
                        rows={[
                          {
                            name: 'Topics',
                            value: (item.status?.topics ?? []).join(', ') || '-',
                          },
                        ]}
                      />
                    </SectionBox>
                  ),
                },
                {
                  id: 'conditions',
                  section: <ConditionsSection resource={item?.jsonData} />,
                },
              ]
            : []
        }
      />
      <Dialog
        open={pendingKey !== null}
        onClose={() => setPendingKey(null)}
        aria-labelledby="connector-config-reveal-title"
        aria-describedby="connector-config-reveal-description"
      >
        <DialogTitle id="connector-config-reveal-title">Reveal sensitive value?</DialogTitle>
        <DialogContent>
          <DialogContentText id="connector-config-reveal-description">
            <Box component="span" sx={{ display: 'block', mb: 1 }}>
              The value of <strong>{pendingKey}</strong> may contain credentials (passwords, tokens,
              API keys). Show it on this page anyway?
            </Box>
            <Box component="span" sx={{ display: 'block', fontSize: 13 }}>
              Once acknowledged, other masked values on this page can be revealed without
              re-prompting. Navigate away to reset.
            </Box>
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingKey(null)}>Cancel</Button>
          <Button onClick={confirmReveal} color="warning" variant="contained" autoFocus>
            Show
          </Button>
        </DialogActions>
      </Dialog>
      <TraceDialog target={trace} onClose={() => setTrace(null)} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
