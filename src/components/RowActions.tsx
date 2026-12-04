import React from 'react';
import { Box } from '@mui/material';

/**
 * The buttons of a table row, on one line. Give the column
 * `gridTemplate: 'min-content'` so it is as wide as its buttons: with the
 * default width, long labels wrap and the last button is cut off.
 */
export function RowActions({ children }: { children: React.ReactNode }) {
  return <Box sx={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>{children}</Box>;
}

/**
 * Value of an actions column. Headlamp's table redraws a cell only when its
 * value changes, so a constant value would keep buttons built from the object
 * as it was first shown: an Edit form with old values, an Approve button on a
 * rebalance already running. The resource version changes with every update.
 */
export function actionsCellValue(item: { metadata: { resourceVersion?: string } }): string {
  return item.metadata.resourceVersion ?? '';
}
