import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaBridge } from '../../resources/kafkaBridge';
import { bridgeDirection, formatDirection } from '../../utils/kafkaClients';
import { KafkaClusterLink } from '../KafkaClusterLink';
import { ReadyChip } from '../ReadyChip';

/** Which way the Bridge moves data: its producer writes to Kafka, its consumer reads. */
function directionText(bridge: KafkaBridge): string {
  const { direction, detail } = bridgeDirection(bridge);
  const text = formatDirection(direction);
  return text === '-' ? detail : `${text} the Kafka cluster (${detail})`;
}

const onOff = (enabled: boolean) => (enabled ? 'Enabled' : 'Disabled');

/** How clients use the Bridge: what it lets them do, and how it reaches Kafka. */
function HttpSection({ bridge }: { bridge: KafkaBridge }) {
  const spec = bridge.spec;
  const timeout = spec?.consumer?.timeoutSeconds;
  const cors = spec?.http?.cors;
  return (
    <SectionBox title="HTTP and Kafka clients">
      <NameValueTable
        rows={[
          { name: 'Producer', value: onOff(bridge.producerEnabled) },
          { name: 'Consumer', value: onOff(bridge.consumerEnabled) },
          {
            name: 'Idle consumer timeout',
            // -1, the default, keeps idle consumers forever.
            value: timeout !== undefined && timeout >= 0 ? `${timeout} s` : 'None',
            hide: !bridge.consumerEnabled,
          },
          { name: 'CORS origins', value: cors?.allowedOrigins?.join(', ') || '-' },
          { name: 'CORS methods', value: cors?.allowedMethods?.join(', ') || '-' },
          { name: 'Authentication', value: bridge.authenticationType || 'None' },
          {
            name: 'TLS trusted certificates',
            value: spec?.tls?.trustedCertificates?.length ?? 0,
          },
        ]}
      />
    </SectionBox>
  );
}

/** Detail page of a KafkaBridge. Read-only. */
export function KafkaBridgeDetail(props: { namespace?: string; name?: string; cluster?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaBridge}
      name={name}
      namespace={namespace}
      cluster={props.cluster}
      withEvents
      extraInfo={item =>
        item
          ? [
              { name: 'Replicas', value: item.replicas },
              {
                name: 'Kafka cluster',
                value: <KafkaClusterLink client={item} servers={item.bootstrapServers} />,
              },
              { name: 'Direction', value: directionText(item) },
              { name: 'Bootstrap servers', value: item.bootstrapServers || '-' },
              { name: 'URL', value: item.url || '-' },
              { name: 'HTTP port', value: item.httpPort },
              {
                name: 'Status',
                value: <ReadyChip status={item.readyStatus} paused={item.reconciliationPaused} />,
              },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              { id: 'http', section: <HttpSection bridge={item} /> },
              { id: 'conditions', section: <ConditionsSection resource={item.jsonData} /> },
            ]
          : []
      }
    />
  );
}
