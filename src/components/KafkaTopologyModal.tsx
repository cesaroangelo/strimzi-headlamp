import React from 'react';
import { Box, Dialog, DialogContent, DialogTitle, IconButton, Typography } from '@mui/material';
import { Icon } from '@iconify/react';
import type { Kafka } from '../resources';
import { KafkaClusterTopology, type EditableResource } from './KafkaClusterTopology';
import { ResourceEditor } from './ResourceEditor';
import { Toast, ToastMessage } from './Toast';

interface KafkaTopologyModalProps {
  /** Kafka cluster to show, or null to keep the dialog closed. */
  kafka: Kafka | null;
  onClose: () => void;
}

/** Full-size dialog with the topology of one Kafka cluster. */
export function KafkaTopologyModal({ kafka, onClose }: KafkaTopologyModalProps) {
  const [editTarget, setEditTarget] = React.useState<EditableResource | null>(null);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);

  return (
    <>
      <Dialog
        open={kafka !== null}
        onClose={onClose}
        fullWidth
        maxWidth="xl"
        aria-labelledby="kafka-topology-title"
      >
        <DialogTitle
          id="kafka-topology-title"
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Box>
            {kafka?.metadata.name}
            <Typography variant="body2" color="text.secondary">
              {kafka?.metadata.namespace} • Cluster topology
            </Typography>
          </Box>
          <IconButton onClick={onClose} aria-label="Close topology">
            <Icon icon="mdi:close" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ backgroundColor: 'background.default' }}>
          {kafka && <KafkaClusterTopology kafka={kafka} onEditResource={setEditTarget} />}
        </DialogContent>
      </Dialog>
      <ResourceEditor
        resource={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={resource =>
          setToast({
            message: `${resource.kind} "${resource.metadata.name}" updated`,
            type: 'success',
          })
        }
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
