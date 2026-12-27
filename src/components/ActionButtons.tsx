import React from 'react';
import { Box } from '@mui/material';

/** The action buttons of a table row or of a page header, on one line. */
export function ActionButtons({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, whiteSpace: 'nowrap' }}>
      {children}
    </Box>
  );
}
