import React from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { catalogState } from '../../catalog/queryState';

export default function CatalogStatus({ loading, failed, count, retry }: {
  loading: boolean; failed: boolean; count: number; retry: () => void;
}) {
  const status = catalogState(loading, failed, count);
  if (status === 'ready') return null;
  if (status === 'error') return <Alert severity="warning" action={<Button onClick={retry} disabled={loading}>Try again</Button>}>Products could not be loaded. Please try again.</Alert>;
  return <Box role="status" sx={{ p: 3, textAlign: 'center', width: '100%' }}>
    {status === 'loading' ? <><CircularProgress size={28}/><Typography>Loading products…</Typography></> : <Typography>No matching products. Try a different search or filter.</Typography>}
  </Box>;
}
