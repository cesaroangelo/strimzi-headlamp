import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { Kafka } from '../../resources/kafka';
import { KafkaTopic } from '../../resources/kafkaTopic';
import { ReadyStatus } from '../ReadyChip';
import { ResourceNameLink } from '../ResourceNameLink';

const BROKER_DEFAULT = 'Broker default';

function ConfigSection({ topic }: { topic: KafkaTopic }) {
  const entries = Object.entries(topic.spec?.config ?? {});
  return (
    <SectionBox title="Configuration">
      {entries.length === 0 ? (
        <NameValueTable rows={[{ name: 'Config', value: 'Broker defaults' }]} />
      ) : (
        <NameValueTable
          rows={entries.map(([key, value]) => ({
            name: key,
            value: typeof value === 'string' ? value : JSON.stringify(value),
          }))}
        />
      )}
    </SectionBox>
  );
}

export function KafkaTopicDetail(props: { namespace?: string; name?: string; cluster?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaTopic}
      name={name}
      namespace={namespace}
      cluster={props.cluster}
      withEvents
      extraInfo={item =>
        item
          ? [
              {
                name: 'Kafka cluster',
                value: <ResourceNameLink to={Kafka} name={item.kafkaClusterName} from={item} />,
              },
              { name: 'Topic name', value: item.topicName },
              {
                name: 'Managed by the operator',
                value: 'No: changes and deletion do not reach Kafka',
                hide: item.managed,
              },
              { name: 'Partitions', value: item.partitions ?? BROKER_DEFAULT },
              { name: 'Replicas', value: item.replicas ?? BROKER_DEFAULT },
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
              { id: 'config', section: <ConfigSection topic={item} /> },
              {
                id: 'conditions',
                section: <ConditionsSection resource={item?.jsonData} />,
              },
            ]
          : []
      }
    />
  );
}
