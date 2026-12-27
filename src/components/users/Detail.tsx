import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { Kafka } from '../../resources/kafka';
import { KafkaUser } from '../../resources/kafkaUser';
import { ReadyStatus } from '../ReadyChip';
import { ResourceNameLink } from '../ResourceNameLink';

type Acl = NonNullable<NonNullable<KafkaUser['spec']['authorization']>['acls']>[number];

function AclSection({ user }: { user: KafkaUser }) {
  return (
    <SectionBox title="ACL rules">
      <SimpleTable
        columns={[
          { label: 'Type', getter: (acl: Acl) => acl.type ?? 'allow' },
          { label: 'Resource', getter: (acl: Acl) => acl.resource.type },
          { label: 'Name', getter: (acl: Acl) => acl.resource.name ?? '-' },
          {
            label: 'Pattern',
            getter: (acl: Acl) =>
              acl.resource.type === 'cluster' ? '-' : (acl.resource.patternType ?? 'literal'),
          },
          {
            label: 'Operations',
            getter: (acl: Acl) => acl.operations?.join(', ') || acl.operation || '-',
          },
          { label: 'Host', getter: (acl: Acl) => acl.host ?? '*' },
        ]}
        data={user.spec?.authorization?.acls ?? []}
        emptyMessage="This user has no ACL rules."
      />
    </SectionBox>
  );
}

function QuotasSection({ user }: { user: KafkaUser }) {
  const quotas = user.spec?.quotas;
  if (!quotas) return null;
  return (
    <SectionBox title="Quotas">
      <NameValueTable
        rows={[
          { name: 'Producer byte rate', value: quotas.producerByteRate ?? '-' },
          { name: 'Consumer byte rate', value: quotas.consumerByteRate ?? '-' },
          { name: 'Request percentage', value: quotas.requestPercentage ?? '-' },
          { name: 'Controller mutation rate', value: quotas.controllerMutationRate ?? '-' },
        ]}
      />
    </SectionBox>
  );
}

export function KafkaUserDetail(props: { namespace?: string; name?: string; cluster?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaUser}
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
              { name: 'Username', value: item.status?.username ?? '-' },
              { name: 'Authentication', value: item.authenticationType || 'None' },
              { name: 'Authorization', value: item.authorizationType },
              {
                name: 'Secret',
                value: item.hasCredentialsSecret ? item.secretName : '-',
              },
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
              { id: 'acls', section: <AclSection user={item} /> },
              { id: 'quotas', section: <QuotasSection user={item} /> },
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
