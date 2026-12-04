import React from 'react';
import { Background, Controls, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useTopologyTheme } from '../../hooks/useTopologyTheme';
import type { EditTarget, TopologyLayout } from '../../utils/topologyLayout';
import { GraphControls } from './GraphControls';
import { toFlowNodes, type LabelData } from './nodes';

/** Height of the graph: the dialog's height less its title and margins. */
export const CANVAS_HEIGHT = 'calc(100vh - 250px)';

export interface TopologyCanvasProps {
  layout: TopologyLayout;
  /** Called with the Kafka cluster or node pool the user clicks. Leave out for a read-only graph. */
  onEdit?: (target: EditTarget) => void;
  /** Shown above the graph, such as warnings about data that could not be loaded. */
  children?: React.ReactNode;
}

/** Draws a topology layout. It reads nothing from the cluster. */
export function TopologyCanvas({ layout, onEdit, children }: TopologyCanvasProps) {
  const theme = useTopologyTheme();
  const editable = Boolean(onEdit);
  const nodes = React.useMemo(
    () => toFlowNodes(layout, theme, editable),
    [layout, theme, editable]
  );

  return (
    <div
      className="strimzi-topology"
      style={{
        width: '100%',
        height: CANVAS_HEIGHT,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: theme.colors.canvasBackground,
        borderRadius: '12px',
        overflow: 'hidden',
        boxShadow: theme.colors.nodeShadow,
      }}
    >
      {children}
      {/* Scoped to this graph: Headlamp's own map uses the same class names. */}
      <style>{`
        .strimzi-topology .react-flow__controls {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
        }
        .strimzi-topology .react-flow__handle {
          opacity: 0 !important;
        }
        .strimzi-topology .react-flow__attribution {
          background: ${theme.colors.controlsBg} !important;
          color: ${theme.colors.controlsText} !important;
          border: 1px solid ${theme.colors.controlsBorder} !important;
          padding: 2px 6px !important;
          border-radius: 4px !important;
          font-size: 10px !important;
          opacity: 0.8 !important;
        }
        .strimzi-topology .react-flow__attribution a {
          color: ${theme.colors.controlsText} !important;
          text-decoration: none !important;
        }
        .strimzi-topology .react-flow__attribution:hover {
          opacity: 1 !important;
        }
      `}</style>
      <ReactFlowProvider>
        <ReactFlow
          style={{ flex: 1, minHeight: 0 }}
          nodes={nodes}
          edges={[]}
          nodesFocusable={false}
          fitView
          fitViewOptions={{ padding: 0.2, includeHiddenNodes: false }}
          minZoom={0.1}
          maxZoom={2.0}
          panOnScroll
          onNodeClick={(_event, node) => {
            const target = (node.data as LabelData).edit;
            if (target && onEdit) onEdit(target);
          }}
        >
          <Background color={theme.colors.gridColor} gap={20} size={1} />
          <Controls showInteractive={false} showFitView={false} showZoom={false}>
            <GraphControls />
          </Controls>
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
