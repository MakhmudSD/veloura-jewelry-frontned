import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Stack, Typography } from '@mui/material';
import { useReactiveVar, useMutation } from '@apollo/client';
import { useRouter } from 'next/router';
import { basketItemsVar, clearBasket, setBasketItems, userVar } from '../../apollo/store';
import { CREATE_ORDER } from '../../apollo/user/mutation';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { confirmedOrder, isConfirmedOrderRejection, orderInput } from '../../libs/checkout/order';
import { beginAttempt, clearAttempt, readAttempt, sameCart, type CheckoutAttempt } from '../../libs/checkout/attempt';

const Checkout = () => {
  const items = useReactiveVar(basketItemsVar);
  const user = useReactiveVar(userVar);
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState<CheckoutAttempt | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const uncertain = !!attempt;
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  const [createOrder] = useMutation(CREATE_ORDER, { context: { silentErrors: true } });
  const input = orderInput(items);
  const quotedTotal = input?.reduce((sum, row) => sum + row.itemPrice * row.itemQuantity, 0);

  useEffect(() => {
    setStorageReady(false); setStorageBlocked(false); setAttempt(null); setAccepted(false); setMessage('');
    if (user.memberType !== 'USER' || !user._id) return;
    try {
      const saved = readAttempt(sessionStorage, user._id); setAttempt(saved);
      if (saved) setMessage('A previous order request was not confirmed. Check My Orders or explicitly retry that exact saved request.');
      setStorageReady(true);
    } catch { setStorageBlocked(true); setMessage('The saved order attempt could not be read. Check My Orders before proceeding.'); }
  }, [user._id, user.memberType]);

  if (user?.memberType !== 'USER' || !user?._id) {
    return <Box p={5} textAlign="center">
      <Typography variant="h5">Sign in with a customer account to place a demo order.</Typography>
      {!user?._id && <Button onClick={() => router.push('/account/join?referrer=/checkout')}>Sign in</Button>}
      <Button onClick={() => router.push('/product')}>Browse products</Button>
    </Box>;
  }

  const submit = async (retry: boolean) => {
    if (!storageReady || storageBlocked || inFlight.current || (retry ? !attempt : !accepted || uncertain || !input)) return;
    inFlight.current = true;
    setLoading(true);
    setMessage('');
    let active: CheckoutAttempt | null = null;
    let sent = false;
    try {
      // Persist before sending; a failed storage write must never permit an unsafely repeatable order.
      active = retry ? readAttempt(sessionStorage, user._id) : beginAttempt(sessionStorage, user._id, input!, () => crypto.randomUUID());
      if (!active || (retry && active.requestId !== attempt?.requestId)) throw Error('Saved order attempt changed');
      setAttempt(active);
      sent = true;
      const { data } = await createOrder({ variables: { input: active.input, requestId: active.requestId } });
      const confirmed = confirmedOrder(data?.createOrder);
      if (!confirmed) throw new Error('Unconfirmed order');
      try { sessionStorage.setItem('veloura:lastDemoOrder', JSON.stringify({ ...confirmed, memberId: active.memberId })); } catch {}
      // Do not clear newer cart edits from a different tab or navigation; only the exact confirmed cart.
      const sameMember = userVar()._id === active.memberId;
      if (sameMember && sameCart(active.input, orderInput(basketItemsVar()))) clearBasket();
      try { clearAttempt(sessionStorage, active.memberId, active.requestId); if (sameMember) setAttempt(null); } catch { /* a recorded key remains safe to replay */ }
      if (sameMember) await router.push('/checkout/success');
    } catch (error) {
      if (!sent) {
        setStorageBlocked(true);
        setMessage('Could not safely save the order request. No new order was sent. Check My Orders.');
      } else if (!retry && active && isConfirmedOrderRejection(error)) {
        try { clearAttempt(sessionStorage, active.memberId, active.requestId); setAttempt(null); }
        catch { setStorageBlocked(true); }
        setMessage('The order was rejected before creation. Check sign-in, current price, quantity and availability.');
      } else {
        // Even a later auth/validation failure does not prove the original ambiguous write failed.
        setMessage('Unable to confirm the saved order request. Check My Orders or explicitly retry this same request. No automatic retry is made.');
      }
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return <Box id="checkout-page" sx={{ maxWidth: 900, mx: 'auto', p: { xs: 2, md: 4 } }}>
    <Typography variant="h4" mb={2}>Your cart</Typography>
    <Alert severity="info" sx={{ mb: 2 }}>Demo order only. No payment is processed or card details collected. The order record will be created; this does not confirm payment or shipment.</Alert>
    {message && <Alert severity="warning" sx={{mb:2}}>{message}</Alert>}
    {!items.length && !uncertain ? <Stack spacing={2}>
      <Typography>Your cart is empty.</Typography>
      <Button onClick={() => router.push('/product')}>Browse products</Button>
      {storageBlocked && <Button onClick={() => router.push('/mypage?category=myOrders')}>Check My Orders</Button>}
    </Stack> : <Stack spacing={2}>
      {items.map((item, index) => <Stack key={item.productId + '-' + index} direction={{ xs: 'column', sm: 'row' }} alignItems="center" spacing={2} sx={{ borderBottom: '1px solid #ddd', pb: 2 }}>
        <Box component="img" src={item.productImages} alt={item.productTitle} sx={{ width: 80, height: 80, objectFit: 'cover' }}/>
        <Box flex={1}><Typography>{item.productTitle}</Typography><Typography>₩{item.productPrice?.toLocaleString()}</Typography></Box>
        <Stack direction="row" alignItems="center">
          <Button aria-label="Decrease quantity" disabled={loading || uncertain || item.itemQuantity <= 1} onClick={() => setBasketItems(items.map((row, i) => i === index ? { ...row, itemQuantity: row.itemQuantity - 1 } : row))}>−</Button>
          <Typography>{item.itemQuantity}</Typography>
          <Button aria-label="Increase quantity" disabled={loading || uncertain || item.itemQuantity >= 99} onClick={() => setBasketItems(items.map((row, i) => i === index ? { ...row, itemQuantity: row.itemQuantity + 1 } : row))}>+</Button>
        </Stack>
        <Button disabled={loading || uncertain} onClick={() => setBasketItems(items.filter((_, i) => i !== index))}>Remove</Button>
      </Stack>)}
      {input ? <Typography variant="h6">Estimated item total: ₩{quotedTotal?.toLocaleString()}</Typography>
        : <Alert severity="warning">Your cart has duplicate or invalid items. Limit: 50 distinct products and 99 units per item. Adjust the cart before continuing.</Alert>}
      <Typography variant="body2">The server checks current prices, quantity and availability before creating the order.</Typography>
      <FormControlLabel control={<Checkbox checked={accepted} onChange={e => setAccepted(e.target.checked)} />} label="I understand this creates a demo order without charging me." />
      <Button variant="contained" disabled={!storageReady || storageBlocked || !input || !accepted || loading || uncertain} onClick={() => submit(false)}>{loading ? <CircularProgress size={24}/> : 'Place demo order (no payment)'}</Button>
      {attempt && <Alert severity="info">Saved request: {attempt.input.length} product lines, ₩{attempt.input.reduce((sum,row)=>sum+row.itemPrice*row.itemQuantity,0).toLocaleString()}. A retry uses these exact saved lines even if your current cart changed.</Alert>}
      {attempt && <Button variant="outlined" disabled={!storageReady || storageBlocked || loading} onClick={() => submit(true)}>Retry same saved request</Button>}
      {(uncertain || storageBlocked) && <Button onClick={() => router.push('/mypage?category=myOrders')}>Check My Orders</Button>}
    </Stack>}
  </Box>;
};
export default withLayoutBasic(Checkout);
