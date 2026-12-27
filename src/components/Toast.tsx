import React from 'react';
import { Alert, Snackbar } from '@mui/material';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  message: string;
  type: ToastType;
  /** Milliseconds before it closes on its own. 4000 by default; an error stays until closed. */
  duration?: number;
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

/**
 * Short message at the bottom right after an action, such as "Topic
 * created". It closes on its own, or with its close button. An error stays
 * open: it says what to fix, and often takes longer to read.
 */
export function Toast({ toast, onClose }: ToastProps) {
  return (
    <Snackbar
      // A new message restarts the timer, even while the previous one shows.
      key={toast ? `${toast.type}:${toast.message}` : undefined}
      open={toast !== null}
      autoHideDuration={toast?.duration ?? (toast?.type === 'error' ? null : 4000)}
      // A click elsewhere on the page should not close an error before it is read.
      onClose={(_event, reason) => reason !== 'clickaway' && onClose()}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      {toast ? (
        <Alert severity={toast.type} variant="filled" onClose={onClose} sx={{ maxWidth: 400 }}>
          {toast.message}
        </Alert>
      ) : undefined}
    </Snackbar>
  );
}
