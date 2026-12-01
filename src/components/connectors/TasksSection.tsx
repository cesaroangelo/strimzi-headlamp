import React from 'react';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KafkaConnector } from '../../resources/kafkaConnector';
import { runtimeStateColor, type ConnectorTask } from '../../utils/connectorActions';
import type { ToastMessage } from '../Toast';
import { RestartButton } from './RestartButton';

/** A stack trace to show, with the title of the dialog. */
export interface TraceTarget {
  title: string;
  trace: string;
}

/** Shows a stack trace reported by Kafka Connect. */
export function TraceDialog({
  target,
  onClose,
}: {
  target: TraceTarget | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby="trace-dialog-title"
    >
      <DialogTitle id="trace-dialog-title">{target?.title}</DialogTitle>
      <DialogContent dividers>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 13 }}>
          {target?.trace}
        </pre>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Chip for a state reported by Kafka Connect. */
export function RuntimeStateChip({ state }: { state: string | undefined }) {
  if (!state) return <>-</>;
  return (
    <Chip
      label={state.toLowerCase()}
      size="small"
      variant="outlined"
      color={runtimeStateColor(state)}
      sx={{ borderRadius: '4px', textTransform: 'capitalize' }}
    />
  );
}

export interface TasksSectionProps {
  connector: KafkaConnector;
  onDone: (toast: ToastMessage) => void;
}

/**
 * The tasks of a connector as Kafka Connect reports them: state, worker,
 * the error of a failed task, and a restart for each.
 */
export function TasksSection({ connector, onDone }: TasksSectionProps) {
  const [trace, setTrace] = React.useState<TraceTarget | null>(null);

  return (
    <SectionBox title="Tasks">
      <SimpleTable
        columns={[
          { label: 'ID', getter: (task: ConnectorTask) => task.id ?? '-' },
          {
            label: 'State',
            getter: (task: ConnectorTask) => <RuntimeStateChip state={task.state} />,
          },
          { label: 'Worker', getter: (task: ConnectorTask) => task.worker_id ?? '-' },
          {
            label: 'Error',
            getter: (task: ConnectorTask) =>
              task.trace ? (
                <Button
                  size="small"
                  color="error"
                  onClick={() =>
                    setTrace({ title: `Error of task ${task.id ?? ''}`, trace: task.trace ?? '' })
                  }
                  aria-label={`Show error of task ${task.id ?? ''}`}
                >
                  Show error
                </Button>
              ) : (
                '-'
              ),
          },
          {
            label: 'Actions',
            getter: (task: ConnectorTask) =>
              task.id !== undefined ? (
                <RestartButton connector={connector} taskId={task.id} onDone={onDone} />
              ) : null,
          },
        ]}
        data={connector.tasks}
        emptyMessage="No tasks reported by Kafka Connect yet."
      />
      <TraceDialog target={trace} onClose={() => setTrace(null)} />
    </SectionBox>
  );
}
