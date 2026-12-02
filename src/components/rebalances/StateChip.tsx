import React from 'react';
import { Chip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { stateChip, type RebalanceState } from '../../utils/rebalance';

/** State of a KafkaRebalance, styled like the plugin's Ready chip. */
export function StateChip({ state, template }: { state?: RebalanceState; template?: boolean }) {
  const theme = useTheme();
  const { label, color } = stateChip(state, template);
  return (
    <Chip
      label={label}
      color={color}
      variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
      size="medium"
      sx={{ borderRadius: '4px' }}
    />
  );
}
