import React from 'react';
import { Alert } from '@mui/material';

/** Why a topic or user would never be ready on the Kafka cluster picked, if there is a reason. */
export function TargetWarning({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <Alert severity="warning" sx={{ mt: 1 }}>
      {message}
    </Alert>
  );
}
