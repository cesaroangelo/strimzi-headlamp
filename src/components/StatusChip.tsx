import React from 'react';
import { Chip, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';

export type StatusColor = 'success' | 'warning' | 'error' | 'info' | 'default';

/**
 * Text and border on a dark background. Headlamp's own error red is too dark
 * to read there, its success is almost white, and its warning is written in a
 * form MUI cannot turn into a border.
 */
const DARK: Partial<Record<StatusColor, string>> = {
  success: '#66bb6a',
  warning: '#ffb568',
  error: '#ef9a9a',
  info: '#4fc3f7',
};

export interface StatusChipProps {
  label: string;
  color?: StatusColor;
  size?: 'small' | 'medium';
  /** Border only, for a second state next to the main one. Always so in dark themes. */
  outlined?: boolean;
  /** Shown on hover, such as the reason of a failure. */
  tooltip?: string;
}

/** The chip of every state the plugin shows, readable in light and dark themes. */
export function StatusChip({
  label,
  color = 'default',
  size = 'medium',
  outlined = false,
  tooltip,
}: StatusChipProps) {
  const isDark = useTheme().palette.mode === 'dark';
  const filled = !isDark && !outlined;
  return (
    <Tooltip title={tooltip ?? ''} describeChild>
      <Chip
        label={label}
        color={color}
        size={size}
        variant={filled ? 'filled' : 'outlined'}
        sx={{
          borderRadius: '4px',
          ...(isDark && { color: DARK[color], border: '1px solid', borderColor: DARK[color] }),
          // White text on MUI's info blue is hard to read; on its dark shade it is not.
          ...(filled && color === 'info' && { backgroundColor: 'info.dark' }),
        }}
      />
    </Tooltip>
  );
}
