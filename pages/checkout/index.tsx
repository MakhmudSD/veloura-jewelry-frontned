import { resolveProductPhoto, productPhotoAlt, productPhotoError } from '../../libs/config';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Stack, Typography } from '@mui/material';
import { useReactiveVar, useMutation } from '@apollo/client';
import { useRouter } from 'next/router';
import { basketItemsVar, clearBasket, setBasketItems, userVar } from '../../apollo/store';
import { ABANDON_ORDER_ATTEMPT, CREATE_ORDER } from '../../apollo/user/mutation';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { confirmedAttemptResolution, confirmedOrder, currentCheckoutSession, isConfirmedOrderRejection, orderInput } from '../../libs/checkout/order';
import { beginAttempt, clearAttempt, readAttempt, sameCart, type CheckoutAttempt } from '../../libs/checkout/attempt';

const Checkout = () => {
  const user = useReactiveVar(userVar);
  const router = useRouter();
  if (user?.memberType !== 'USER' || !user?._id) {
    return <Box p={5} textAlign="center">
      <Typography variant="h5">Sign in with a customer account to place a demo order.</Typography>
      {!user?._id && <Button onClick={() => router.push('/account/join?referrer=/checkout')}>Sign in</Button>}
      <Button onClick={() => router.push('/product')}>Browse products</Button>
    </Box>;
  }
  return <CustomerCheckout key={user._id} memberId={user._id} />;
};

const CustomerCheckout = ({memberId}:{memberId:string}) => {
  const items = useReactiveVar(basketItemsVar);
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState<CheckoutAttempt | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const uncertain = !!attempt;
  const [message, setMessage] = useState('');
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const mounted = useRef(false);
  const current = () => currentCheckoutSession(memberId, mounted.current, userVar());
  const inFlight = useRef(false);
  const [createOrder] = useMutation(CREATE_ORDER, { context: { silentErrors: true } });
  const [abandonOrderAttempt] = useMutation(ABANDON_ORDER_ATTEMPT, { context: { silentErrors: true } });
  const input = orderInput(items);
  const quotedTotal = input?.reduce((sum, row) => sum + row.itemPrice * row.itemQuantity, 0);

  useEffect(() => {
    mounted.current = true;
    try {
      const saved = readAttempt(sessionStorage, memberId); setAttempt(saved);
      if (saved) setMessage('A previous order request was not confirmed. Check My Orders or explicitly retry that exact saved request.');
      setStorageReady(true);
    } catch { setStorageBlocked(true); setMessage('The saved order attempt could not be read. Check My Orders before proceeding.'); }
    return () => { mounted.current = false; };
  }, [memberId]);

  const recordReceipt = async (active: CheckoutAttempt, confirmed: {orderId:string;total:number}) => {
    // A late A response may reconcile only A's saved key, never change B's receipt/cart/navigation.
    let cleared = false;
    try { cleared = clearAttempt(sessionStorage, active.memberId, active.requestId); } catch { /* committed key remains safe to replay */ }
    if (!current()) return;
    if (cleared && sameCart(active.input, orderInput(basketItemsVar()))) {
      try { clearBasket(); } catch { /* confirmed order remains confirmed */ }
    }
    if (cleared) setAttempt(null);
    else setStorageBlocked(true);
    setAccepted(false);
    try {
      sessionStorage.setItem('veloura:lastDemoOrder', JSON.stringify({ ...confirmed, memberId: active.memberId }));
      await router.push('/checkout/success');
    } catch { if (current()) setMessage(`Demo order recorded. Order reference: ${confirmed.orderId}. No payment was processed. Check My Orders.`); }

  };

  const submit = async (retry: boolean) => {
    if (!current() || !storageReady || storageBlocked || inFlight.current || (retry ? !attempt : !accepted || uncertain || !input)) return;
    inFlight.current = true;
    setLoading(true);
    setMessage(''); setConfirmAbandon(false);
    let active: CheckoutAttempt | null = null;
    let sent = false;
    try {
      // Persist before sending; a failed storage write must never permit an unsafely repeatable order.
      active = retry ? readAttempt(sessionStorage, memberId) : beginAttempt(sessionStorage, memberId, input!, () => crypto.randomUUID());
      if (!active || (retry && active.requestId !== attempt?.requestId)) throw Error('Saved order attempt changed');
      setAttempt(active);
      sent = true;
      const { data } = await createOrder({ variables: { input: active.input, requestId: active.requestId } });
      const confirmed = confirmedOrder(data?.createOrder);
      if (!confirmed) throw new Error('Unconfirmed order');
      await recordReceipt(active, confirmed);
    } catch (error) {
      if (!sent) {
        if (current()) { setStorageBlocked(true); setMessage('Could not safely save the order request. No new order was sent. Check My Orders.'); }
      } else if (current()) {
        setMessage(isConfirmedOrderRejection(error)
          ? retry
            ? 'The retry was rejected. That does not prove the earlier request failed. Check My Orders or cancel the unresolved request to safely resolve it.'
            : 'The order request was rejected. Check My Orders or cancel the saved request before editing your cart.'
          : 'Unable to confirm the saved order request. Check My Orders or explicitly retry this same request. No automatic retry is made.');
      }
    } finally {
      inFlight.current = false;
      if (current()) setLoading(false);
    }
  };

  const resolveAbandon = async () => {
    if (!current() || !confirmAbandon || !attempt || !storageReady || storageBlocked || inFlight.current) return;
    inFlight.current = true;
    setLoading(true); setMessage(''); setConfirmAbandon(false);
    try {
      const active = readAttempt(sessionStorage, memberId);
      if (!active || active.requestId !== attempt.requestId) throw Error('Saved request changed');
      const {data} = await abandonOrderAttempt({variables:{requestId:active.requestId}});
      const resolution = confirmedAttemptResolution(data?.abandonOrderAttempt);
      if (!resolution) throw Error('Unconfirmed resolution');
      if (resolution.status === 'COMMITTED') {
        await recordReceipt(active, resolution.receipt);
      } else {
        // This terminal status is emitted only after backend durable arbitration;
        // no concurrent creator can commit the abandoned key after this result.
        if (!clearAttempt(sessionStorage, memberId, active.requestId)) throw Error('A different saved request needs resolution');
        if (current()) {
          setAttempt(null); setAccepted(false);
          setMessage('The unresolved request was cancelled; no order can be created using that request. Review current prices and availability and update your cart before placing a new order.');
        }
      }
    } catch {
      if (current()) setMessage('Unable to confirm cancellation of the unresolved request. Your saved request remains locked. Check My Orders, retry the same request, or contact Customer Service.');
    } finally {
      inFlight.current = false;
      if (current()) setLoading(false);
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
        <Box component="img" src={resolveProductPhoto(item.productImages)} alt={productPhotoAlt(item.productTitle, item.productImages)} onError={e => productPhotoError(e, item.productTitle)} sx={{ width: 80, height: 80, objectFit: 'cover' }}/>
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
      {attempt && !confirmAbandon && <Button color="warning" disabled={!storageReady || storageBlocked || loading} onClick={()=>setConfirmAbandon(true)}>Cancel unresolved request</Button>}
      {attempt && confirmAbandon && <Alert severity="warning">Ask the server to prevent the original request from creating an order. If that order already exists, its receipt will be shown instead. An unconfirmed cancellation keeps this cart locked.
        <Stack direction="row"><Button disabled={loading} onClick={()=>setConfirmAbandon(false)}>Back</Button><Button color="warning" disabled={loading || storageBlocked} onClick={()=>void resolveAbandon()}>Confirm cancellation of unresolved request</Button></Stack>
      </Alert>}
      {attempt && <Typography variant="caption">Saved request reference: {attempt.requestId}</Typography>}
      {attempt && <Button onClick={()=>router.push('/cs?tab=contact')}>Contact Customer Service</Button>}
      {(uncertain || storageBlocked) && <Button onClick={() => router.push('/mypage?category=myOrders')}>Check My Orders</Button>}
    </Stack>}
  </Box>;
};
export default withLayoutBasic(Checkout);
