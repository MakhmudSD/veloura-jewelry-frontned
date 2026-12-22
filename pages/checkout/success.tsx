import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useRouter } from 'next/router';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';

const CheckoutSuccess = () => {
  const router = useRouter();
  const user = useReactiveVar(userVar);
  const [record, setRecord] = useState<{ orderId: string; total: number; memberId: string } | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('veloura:lastDemoOrder');
      const order = raw ? JSON.parse(raw) : null;
      if (order && typeof order.orderId === 'string' && order.orderId.trim() && typeof order.memberId === 'string' && Number.isFinite(order.total)) setRecord(order);
      // One navigation receipt only. URL parameters cannot create a success claim.
      sessionStorage.removeItem('veloura:lastDemoOrder');
    } catch {}
  }, []);
  return <Box sx={{ maxWidth: 680, mx: 'auto', p: 4 }}>
    {record && user?._id === record.memberId ? <>
      <Typography variant="h4">Demo order recorded</Typography>
      <Alert severity="info">No payment was processed. Check My Orders for the server's current order status.</Alert>
      <Typography>Order reference: {record.orderId}</Typography>
      <Typography>Order total: ₩{record.total.toLocaleString()}</Typography>
    </> : <>
      <Typography variant="h4">Order receipt</Typography>
      <Alert severity="info">No confirmed order receipt for this visit. Check My Orders to see your order records.</Alert>
    </>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} mt={3}>
      <Button variant="contained" onClick={() => router.push('/mypage?category=myOrders')}>My Orders</Button>
      <Button variant="outlined" onClick={() => router.push('/product')}>Continue shopping</Button>
    </Stack>
  </Box>;
};
export default CheckoutSuccess;
