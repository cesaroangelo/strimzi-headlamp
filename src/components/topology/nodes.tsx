import React from 'react';
import type { Node } from '@xyflow/react';
import { Icon } from '@iconify/react';
import { Chip, useTheme } from '@mui/material';
import type { TopologyTheme } from '../../hooks/useTopologyTheme';
import { readyChipProps, type ReadyChipProps } from '../../utils/readyChip';
import { hexToRgba } from '../../utils/topologyColors';
import type { EditTarget, GroupBox, PodBox, TopologyLayout } from '../../utils/topologyLayout';

const ACCENT = '#0baf9e';
const POD_ACCENT = '#00ACC1';
const ICON_SIZE = 40;
const BORDER = 2;

const ICONS: Record<GroupBox['kind'], string> = {
  Namespace: 'mdi:square-rounded-outline',
  Kafka: 'mdi:apache-kafka',
  KafkaNodePool: 'mdi:server',
  StrimziPodSet: 'mdi:view-grid-outline',
};

/** Background opacity grows with each level of nesting. */
const OPACITY: Record<GroupBox['kind'], number> = {
  Namespace: 0.25,
  Kafka: 0.3,
  KafkaNodePool: 0.35,
  StrimziPodSet: 0.35,
};
const POD_OPACITY = 0.4;

/** Data of a label node. `edit` makes a click open the resource in the editor. */
export interface LabelData extends Record<string, unknown> {
  label: React.ReactNode;
  edit?: EditTarget;
}

function ResourceIcon({ icon, color }: { icon: string; color: string }) {
  return (
    <div
      style={{
        width: ICON_SIZE,
        height: ICON_SIZE,
        borderRadius: '50%',
        background: `${color}20`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon icon={icon} width={ICON_SIZE * 0.6} height={ICON_SIZE * 0.6} style={{ color }} />
    </div>
  );
}

/** Text colour of each chip colour on the dark canvas. */
const DARK_COLORS: Record<ReadyChipProps['color'], string> = {
  success: '#34d399',
  warning: '#f87171',
  default: '#9ca3af',
};

function StatusBadge({ status }: { status: ReadyChipProps }) {
  const isDark = useTheme().palette.mode === 'dark';
  const darkColor = DARK_COLORS[status.color];
  return (
    <Chip
      label={status.label}
      variant={isDark ? 'outlined' : 'filled'}
      size="medium"
      color={status.color}
      sx={{
        borderRadius: '4px',
        ...(isDark && {
          borderColor: darkColor,
          color: darkColor,
          backgroundColor: hexToRgba(darkColor, 0.15),
        }),
      }}
    />
  );
}

function textStyle(theme: TopologyTheme, size: 'small' | 'medium' | 'large') {
  return {
    fontSize: theme.typography.fontSize[size],
    fontWeight:
      size === 'large' ? theme.typography.fontWeight.bold : theme.typography.fontWeight.medium,
    fontFamily: theme.typography.fontFamily,
    color: size === 'small' ? theme.colors.nodeTextSecondary : theme.colors.nodeText,
    letterSpacing: theme.typography.letterSpacing,
    whiteSpace: 'nowrap' as const,
  };
}

/** Icon, kind and name of a box, with its detail line, status and edit hint. */
function GroupLabel({
  group,
  theme,
  editable,
}: {
  group: GroupBox;
  theme: TopologyTheme;
  editable: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
        cursor: editable ? 'pointer' : 'default',
      }}
    >
      <ResourceIcon icon={ICONS[group.kind]} color={ACCENT} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          lineHeight: '1.3',
          alignItems: 'flex-start',
          flex: 1,
        }}
      >
        <span style={textStyle(theme, 'large')}>{group.kind}</span>
        <span style={textStyle(theme, 'medium')}>{group.name}</span>
        {group.detail && (
          <span style={{ ...textStyle(theme, 'small'), marginTop: '2px' }}>{group.detail}</span>
        )}
        {group.status && (
          <div style={{ marginTop: '6px' }}>
            <StatusBadge status={group.status} />
          </div>
        )}
      </div>
      {editable && (
        <Icon
          icon="mdi:pencil-outline"
          width={16}
          height={16}
          style={{ color: ACCENT, flexShrink: 0, margin: '8px 6px 0' }}
          aria-label={`Edit ${group.kind} ${group.name}`}
        />
      )}
    </div>
  );
}

function PodCard({ pod, theme }: { pod: PodBox; theme: TopologyTheme }) {
  const field = (name: string, value: React.ReactNode, style?: React.CSSProperties) => (
    <div style={style}>
      <strong style={{ color: theme.colors.nodeText }}>{name}:</strong> {value}
    </div>
  );
  return (
    <div
      style={{
        padding: '6px',
        boxSizing: 'border-box',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
        <ResourceIcon icon="mdi:cube" color={POD_ACCENT} />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            lineHeight: '1.3',
            alignItems: 'flex-start',
          }}
        >
          <span style={textStyle(theme, 'large')}>Pod</span>
          <span style={textStyle(theme, 'medium')}>{pod.title}</span>
        </div>
      </div>
      <div
        style={{
          fontSize: '13px',
          fontFamily: theme.typography.fontFamily,
          color: theme.colors.nodeTextSecondary,
          lineHeight: '1.5',
          fontWeight: theme.typography.fontWeight.medium,
          flex: 1,
          textAlign: 'left',
        }}
      >
        {field('ID', pod.nodeId)}
        {field('Role', pod.role)}
        {field('IP', pod.podIP, {
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        })}
        {field('Phase', pod.phase)}
      </div>
      <div style={{ marginTop: '6px', textAlign: 'center' }}>
        <StatusBadge status={readyChipProps(pod.ready ? 'True' : 'False')} />
      </div>
    </div>
  );
}

const transparent = { background: 'transparent', border: 'none', padding: 0 };

/**
 * React Flow nodes for a layout. Each box becomes a group node with a label
 * node inside it, so the label can be clicked on its own. Pass `editable` to
 * mark the Kafka cluster and node pool labels as clickable.
 */
export function toFlowNodes(layout: TopologyLayout, theme: TopologyTheme, editable: boolean) {
  const border = `${BORDER}px solid ${theme.colors.nodeBorder}`;
  const nodes: Node[] = [];

  for (const group of layout.groups) {
    const outer = group.kind === 'Namespace' || group.kind === 'Kafka';
    nodes.push({
      id: group.id,
      type: 'group',
      position: { x: group.x, y: group.y },
      data: { label: '' },
      style: {
        width: group.width,
        height: group.height,
        backgroundColor: hexToRgba(theme.colors.nodeBackground, OPACITY[group.kind]),
        border,
        borderRadius: outer ? '16px' : '12px',
        boxShadow: outer ? undefined : '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
      },
      ...(group.parentId && { parentId: group.parentId, extent: 'parent' as const }),
    });

    const edit = editable ? group.edit : undefined;
    const data: LabelData = {
      label: <GroupLabel group={group} theme={theme} editable={Boolean(edit)} />,
      edit,
    };
    nodes.push({
      id: `${group.id}-label`,
      type: 'default',
      position: { x: 20, y: 20 },
      data,
      style: transparent,
      parentId: group.id,
      draggable: false,
      selectable: false,
    });
  }

  for (const pod of layout.pods) {
    nodes.push({
      id: pod.id,
      type: 'default',
      position: { x: pod.x, y: pod.y },
      data: { label: <PodCard pod={pod} theme={theme} /> },
      style: {
        background: hexToRgba(theme.colors.nodeBackground, POD_OPACITY),
        border,
        borderRadius: '12px',
        padding: 0,
        width: pod.width,
        height: pod.height,
        boxShadow: theme.colors.nodeShadow,
        overflow: 'hidden',
      },
      parentId: pod.parentId,
      extent: 'parent' as const,
    });
  }
  return nodes;
}
