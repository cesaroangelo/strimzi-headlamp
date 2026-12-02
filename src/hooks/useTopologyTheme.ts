import { useTheme } from '@mui/material/styles';
import { useMemo } from 'react';

/** Colours and type of the topology graph, for the light or dark theme. */
export interface TopologyTheme {
  colors: {
    canvasBackground: string;
    gridColor: string;
    nodeBackground: string;
    nodeBorder: string;
    nodeText: string;
    nodeTextSecondary: string;
    nodeShadow: string;
    controlsBg: string;
    controlsBorder: string;
    controlsText: string;
  };
  typography: {
    fontFamily: string;
    fontSize: { small: string; medium: string; large: string };
    fontWeight: { medium: number; bold: number };
    letterSpacing: string;
  };
}

/**
 * Theme of the topology graph, derived from Headlamp's MUI theme. The light
 * theme uses greys of its own, with more contrast than the theme's on the
 * white canvas.
 */
export function useTopologyTheme(): TopologyTheme {
  const muiTheme = useTheme();
  const isDark = muiTheme.palette.mode === 'dark';

  return useMemo(
    () => ({
      colors: {
        canvasBackground: isDark ? '#1a1a1a' : '#ffffff',
        gridColor: isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(80, 80, 80, 0.65)',
        nodeBackground: isDark ? muiTheme.palette.background.paper : '#f3f4f6',
        nodeBorder: isDark ? muiTheme.palette.divider : '#d1d5db',
        nodeText: isDark ? muiTheme.palette.text.primary : '#374151',
        nodeTextSecondary: isDark ? muiTheme.palette.text.secondary : '#6b7280',
        nodeShadow: isDark ? '0 4px 6px rgba(0, 0, 0, 0.4)' : '0 4px 6px rgba(0, 0, 0, 0.1)',
        controlsBg: isDark ? '#334155' : '#f1f5f9',
        controlsBorder: isDark ? '#475569' : '#cbd5e1',
        controlsText: isDark ? muiTheme.palette.text.primary : '#374151',
      },
      typography: {
        fontFamily: muiTheme.typography.fontFamily ?? '',
        fontSize: {
          small: String(muiTheme.typography.caption.fontSize ?? '12px'),
          medium: String(muiTheme.typography.body2.fontSize ?? '14px'),
          large: String(muiTheme.typography.body1.fontSize ?? '18px'),
        },
        fontWeight: {
          medium: Number(muiTheme.typography.fontWeightMedium) || 500,
          bold: Number(muiTheme.typography.fontWeightBold) || 700,
        },
        letterSpacing: '0.01em',
      },
    }),
    [muiTheme, isDark]
  );
}
