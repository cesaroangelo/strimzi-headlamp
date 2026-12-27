import React from 'react';
import { Box, Typography } from '@mui/material';
import { resourceStatus, type ReadyLike } from '../utils/readyChip';
import { StatusChip } from './StatusChip';

/** Status of a Strimzi resource: Ready, Not ready with the reason on hover, or Paused. */
export function ReadyChip({ resource }: { resource: ReadyLike }) {
  const { label, color, reason } = resourceStatus(resource);
  return <StatusChip label={label} color={color} tooltip={reason} />;
}

/** The Status row of a detail page: the chip, and under it why the resource is not ready. */
export function ReadyStatus({ resource }: { resource: ReadyLike }) {
  const { reason } = resourceStatus(resource);
  return (
    <Box>
      <ReadyChip resource={resource} />
      {reason && (
        <Typography variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
          {reason}
        </Typography>
      )}
    </Box>
  );
}
