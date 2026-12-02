import React from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import { Icon } from '@iconify/react';
import { Box, Button, ButtonGroup, useTheme } from '@mui/material';

/** Round button of the zoom controls. */
function GraphControlButton({
  children,
  onClick,
  title,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
}) {
  const theme = useTheme();

  const sx = {
    width: '32px',
    height: '32px',
    padding: 0,
    minWidth: '32px',
    borderRadius: '50%',
    '> svg': { width: '14px', height: '14px' },
    fontSize: 'x-small',
    backgroundColor: theme.palette.background.paper,
    color: theme.palette.text.primary,
    border: 'none',
    boxShadow:
      theme.palette.mode === 'dark' ? '0 2px 4px rgba(0,0,0,0.3)' : '0 2px 4px rgba(0,0,0,0.1)',
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
    '&.Mui-disabled': {
      backgroundColor: theme.palette.action.disabledBackground,
      color: theme.palette.action.disabled,
    },
  };

  return (
    <Button disabled={disabled} sx={sx} variant="contained" title={title} onClick={onClick}>
      {children}
    </Button>
  );
}

/** Zoom and fit controls, styled like Headlamp's own graph. */
export function GraphControls({ children }: { children?: React.ReactNode }) {
  const minZoomReached = useStore(it => it.transform[2] <= it.minZoom);
  const maxZoomReached = useStore(it => it.transform[2] >= it.maxZoom);
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  return (
    <Box display="flex" gap={1} flexDirection="column">
      <ButtonGroup
        sx={{
          borderRadius: '40px',
          '> .MuiButtonGroup-grouped': { minWidth: '32px' },
        }}
        orientation="vertical"
        variant="contained"
      >
        <GraphControlButton disabled={maxZoomReached} title="Zoom in" onClick={() => zoomIn()}>
          <Icon icon="mdi:plus" />
        </GraphControlButton>
        <GraphControlButton disabled={minZoomReached} title="Zoom out" onClick={() => zoomOut()}>
          <Icon icon="mdi:minus" />
        </GraphControlButton>
      </ButtonGroup>
      <ButtonGroup
        sx={{
          borderRadius: '40px',
          '> .MuiButtonGroup-grouped': { minWidth: '32px' },
        }}
        orientation="vertical"
        variant="contained"
      >
        <GraphControlButton title="Fit to screen" onClick={() => fitView()}>
          <Icon icon="mdi:fit-to-screen" />
        </GraphControlButton>
        <GraphControlButton
          title="Zoom to 100%"
          onClick={() => fitView({ minZoom: 1.0, maxZoom: 1.0 })}
        >
          100%
        </GraphControlButton>
      </ButtonGroup>
      {children}
    </Box>
  );
}
