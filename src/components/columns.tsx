/** Columns that several lists share. */
import React from 'react';
import type { ResourceTableColumn } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka } from '../resources/kafka';
import { resourceStatus, type ReadyLike } from '../utils/readyChip';
import { ActionButtons } from './ActionButtons';
import { ReadyChip } from './ReadyChip';
import { ResourceNameLink, type ResourceNameLinkProps } from './ResourceNameLink';

/**
 * Width of a column of chips or buttons. With the default width, an equal
 * share of the table, long labels are cut off.
 */
export const FIT_CONTENT = 'min-content';

/**
 * Value of a status column, for sorting and search. It holds the reason too:
 * Headlamp's table redraws a cell only when its value changes, so without it
 * the chip would keep an old reason.
 */
export function statusValue(label: string, reason: string | undefined): string {
  return reason ? `${label}: ${reason}` : label;
}

/**
 * The Status column: the `Ready` condition, or Paused. Place it right after
 * the name, namespace and cluster: in a narrow window Headlamp hides the
 * columns on the right first, and a plugin cannot tell it which ones matter.
 */
export function statusColumn<T extends { jsonData: ReadyLike }>(): ResourceTableColumn<T> {
  return {
    id: 'status',
    label: 'Status',
    gridTemplate: FIT_CONTENT,
    getValue: (item: T) => {
      const { label, reason } = resourceStatus(item.jsonData);
      return statusValue(label, reason);
    },
    render: (item: T) => <ReadyChip resource={item.jsonData} />,
  };
}

/** The Kafka cluster in the resource's `strimzi.io/cluster` label, as a link. */
export function kafkaClusterColumn<
  T extends ResourceNameLinkProps['from'] & { kafkaClusterName: string },
>(): ResourceTableColumn<T> {
  return {
    id: 'kafka-cluster',
    label: 'Kafka cluster',
    getValue: (item: T) => item.kafkaClusterName || '-',
    render: (item: T) => <ResourceNameLink to={Kafka} name={item.kafkaClusterName} from={item} />,
  };
}

/**
 * The Actions column. Its value is the resource version, which changes with
 * every update: a constant value would keep buttons built from the object as
 * it was first shown, such as an Edit form with old values, or an Approve
 * button on a rebalance already running.
 */
export function actionsColumn<T extends { metadata: { resourceVersion?: string } }>(
  render: (item: T) => React.ReactNode
): ResourceTableColumn<T> {
  return {
    id: 'actions',
    label: 'Actions',
    gridTemplate: FIT_CONTENT,
    sort: false,
    disableFiltering: true,
    getValue: (item: T) => item.metadata.resourceVersion ?? '',
    render: (item: T) => <ActionButtons>{render(item)}</ActionButtons>,
  };
}
