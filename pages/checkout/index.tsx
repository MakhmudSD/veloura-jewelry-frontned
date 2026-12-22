import React, { useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Stack, Typography } from '@mui/material';
import { useReactiveVar, useMutation } from '@apollo/client';
import { useRouter } from 'next/router';
import { basketItemsVar, clearBasket, setBasketItems, userVar } from '../../apollo/store';
import { CREATE_ORDER } from '../../apollo/user/mutation';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { confirmedOrder, isConfirmedOrderRejection, orderInput } from '../../libs/checkout/order';

const Checkout = () => {
  const items = useReactiveVar(basketItemsVar);
  const user = useReactiveVar(userVar);
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  const [createOrder] = useMutation(CREATE_ORDER, { context: { silentErrors: true } });
  const input = orderInput(items);
  const quotedTotal = input?.reduce((sum, row) => sum + row.itemPrice * row.itemQuantity, 0);

  if (user?.memberType !== 'USER' || !user?._id) {
    return <Box p={5} textAlign="center">
      <Typography variant="h5">Sign in with a customer account to place a demo order.</Typography>
      {!user?._id && <Button onClick={() => router.push('/account/join?referrer=/checkout')}>Sign in</Button>}
      <Button onClick={() => router.push('/product')}>Browse products</Button>
    </Box>;
  }

  const submit = async () => {
    if (!accepted || inFlight.current || uncertain || !input) return;
    inFlight.current = true;
    setLoading(true);
    setMessage('');
    try {
      // Only product identifiers, quantities and quoted prices. Backend rechecks all values.
      const { data } = await createOrder({ variables: { input } });
      const confirmed = confirmedOrder(data?.createOrder);
      if (!confirmed) throw new Error('Unconfirmed order');
      try { sessionStorage.setItem('veloura:lastDemoOrder', JSON.stringify({ ...confirmed, memberId: user._id })); } catch {}
      clearBasket();
      await router.push('/checkout/success');
    } catch (error) {
      if (isConfirmedOrderRejection(error)) {
        setMessage('The order was rejected before creation. Check sign-in, current price, quantity and availability. Your cart is editable.');
      } else {
        // Never automatically repeat a write after an ambiguous response.
        setUncertain(true);
        setMessage('We could not confirm this order. Check My Orders before placing another order. Your cart is retained if creation was not confirmed.');
      }
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return <Box id="checkout-page" sx={{ maxWidth: 900, mx: 'auto', p: { xs: 2, md: 4 } }}>
    <Typography variant="h4" mb={2}>Your cart</Typography>
    <Alert severity="info" sx={{ mb: 2 }}>Demo order only. No payment is processed or card details collected. The order record will be created; this does not confirm payment or shipment.</Alert>
    {!items.length ? <Stack spacing={2}>
      <Typography>Your cart is empty.</Typography>
      <Button onClick={() => router.push('/product')}>Browse products</Button>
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
      {message && <Alert severity="warning">{message}</Alert>}
      <Button variant="contained" disabled={!input || !accepted || loading || uncertain} onClick={submit}>{loading ? <CircularProgress size={24}/> : 'Place demo order (no payment)'}</Button>
      {uncertain && <Button onClick={() => router.push('/mypage?category=myOrders')}>Check My Orders</Button>}
    </Stack>}
  </Box>;
};
export default withLayoutBasic(Checkout);
