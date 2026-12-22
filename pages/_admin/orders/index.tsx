import { useRef, useState } from 'react';
import { useMutation, useQuery, useReactiveVar } from '@apollo/client';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import withAdminLayout from '../../../libs/components/layout/LayoutAdmin';
import { userVar } from '../../../apollo/store';
import { CANCEL_ORDER_BY_ADMIN, FINISH_ORDER_BY_ADMIN, GET_ORDER_BY_ADMIN, GET_ORDERS_BY_ADMIN, PROCESS_ORDER_BY_ADMIN } from '../../../apollo/admin/orders';
import { allowedFulfillmentActions, fulfillmentLabel, type Action, type FulfillmentRow } from '../../../libs/checkout/fulfillment';

type OrderSummary = FulfillmentRow & { orderTotal: number; createdAt: string };
type OrderDetail = OrderSummary & { orderItems: { _id:string; productId:string; itemQuantity:number; itemPrice:number; productData?: {productTitle?: string} | null }[] };
const titles: Record<Action,string> = { process:'Reserve stock and process', finish:'Complete fulfillment', cancel:'Cancel order' };
const PAGE_SIZE = 20;
const AdminOrders = () => {
  const user = useReactiveVar(userVar);
  const admin = user.memberType === 'ADMIN' && !!user._id;
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const list = useQuery<{getOrdersByAdmin:OrderSummary[]}>(GET_ORDERS_BY_ADMIN, {skip:!admin, variables:{input:{page,limit:PAGE_SIZE,...(status?{orderStatus:status}:{})}}, fetchPolicy:'network-only', notifyOnNetworkStatusChange:true, context:{silentErrors:true}});
  const detail = useQuery<{getOrderByAdmin:OrderDetail}>(GET_ORDER_BY_ADMIN, {skip:!admin || !selected, variables:{orderId:selected || ''}, fetchPolicy:'network-only', context:{silentErrors:true}});
  const [process] = useMutation(PROCESS_ORDER_BY_ADMIN, {context:{silentErrors:true}});
  const [finish] = useMutation(FINISH_ORDER_BY_ADMIN, {context:{silentErrors:true}});
  const [cancel] = useMutation(CANCEL_ORDER_BY_ADMIN, {context:{silentErrors:true}});
  const order = detail.data?.getOrderByAdmin?._id === selected ? detail.data.getOrderByAdmin : undefined;
  const rows = list.data?.getOrdersByAdmin || [];
  const perform = async () => {
    if (!admin || !order || !pending || lock.current || !allowedFulfillmentActions(order).includes(pending)) return;
    lock.current = true; setBusy(true); setMessage('');
    const action = pending;
    try {
      const result = await ({process,finish,cancel}[action])({variables:{orderId:order._id}});
      const field = {process:'processOrderByAdmin',finish:'finishOrderByAdmin',cancel:'cancelOrderByAdmin'}[action];
      const expected = {process:'PROCESS',finish:'FINISH',cancel:'CANCEL'}[action];
      if (result.data?.[field]?._id !== order._id || result.data[field].orderStatus !== expected) throw Error('Unconfirmed transition');
      setMessage(`Order updated: ${fulfillmentLabel(result.data[field])}. No payment was made.`);
    } catch { setMessage('Unable to confirm the change. Refresh the order before choosing another action.'); }
    finally {
      setPending(null);
      // Reconcile with server state even after uncertain network responses. No automatic mutation retry.
      await Promise.allSettled([detail.refetch(), list.refetch()]);
      setBusy(false); lock.current = false;
    }
  };
  if (!admin) return null;
  return <Box sx={{p:4}}>
    <Typography variant="h4" mb={2}>Order fulfillment</Typography>
    <Alert severity="info" sx={{mb:2}}>Demo orders are unpaid requests. Processing reserves available stock, completion consumes that reservation, and cancellation releases only reserved stock. Legacy processing without a confirmed reservation cannot be completed.</Alert>
    <Stack direction="row" spacing={2} mb={2} alignItems="center">
      <TextField select size="small" label="Order status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);setSelected(null);}} sx={{minWidth:180}}>
        <MenuItem value="">All</MenuItem><MenuItem value="PAUSE">Pending</MenuItem><MenuItem value="PROCESS">Processing</MenuItem><MenuItem value="FINISH">Completed</MenuItem><MenuItem value="CANCEL">Cancelled</MenuItem>
      </TextField>
      <Button disabled={list.loading || busy} onClick={()=>void list.refetch()}>Refresh</Button>
    </Stack>
    {list.loading ? <CircularProgress/> : list.error ? <Alert severity="warning">Orders could not be loaded. Try refreshing.</Alert> : rows.length===0 ? <Typography>No orders found.</Typography> : <Table size="small">
      <TableHead><TableRow><TableCell>Order</TableCell><TableCell>Status</TableCell><TableCell>Recorded total</TableCell><TableCell>Created</TableCell><TableCell>Details</TableCell></TableRow></TableHead>
      <TableBody>{rows.map(row=><TableRow key={row._id}><TableCell>{row._id}</TableCell><TableCell>{fulfillmentLabel(row)}</TableCell><TableCell>₩{row.orderTotal?.toLocaleString()}</TableCell><TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell><TableCell><Button disabled={busy} onClick={()=>{setSelected(row._id);setMessage('');}}>View order</Button></TableCell></TableRow>)}</TableBody>
    </Table>}
    <Stack direction="row" spacing={2} mt={2} alignItems="center"><Button disabled={page<=1||list.loading||busy} onClick={()=>setPage(n=>n-1)}>Previous</Button><Typography>Page {page}</Typography><Button disabled={rows.length<PAGE_SIZE||list.loading||busy} onClick={()=>setPage(n=>n+1)}>Next</Button></Stack>
    <Dialog open={!!selected} onClose={()=>{if(!busy){setSelected(null);setPending(null);}}} fullWidth maxWidth="md">
      <DialogTitle>Order details</DialogTitle>
      <DialogContent>
        {detail.loading ? <CircularProgress/> : detail.error||!order ? <Alert severity="warning">Could not load order details. <Button onClick={()=>void detail.refetch()}>Try again</Button></Alert> : <Stack spacing={2}>
          <Typography>{fulfillmentLabel(order)}</Typography><Typography>Recorded total ₩{order.orderTotal?.toLocaleString()}</Typography>
          <Table size="small"><TableHead><TableRow><TableCell>Item</TableCell><TableCell>Quantity</TableCell><TableCell>Recorded price</TableCell></TableRow></TableHead><TableBody>{order.orderItems?.map(item=><TableRow key={item._id}><TableCell>{item.productData?.productTitle || item.productId}</TableCell><TableCell>{item.itemQuantity}</TableCell><TableCell>₩{item.itemPrice?.toLocaleString()}</TableCell></TableRow>)}</TableBody></Table>
          {message&&<Alert severity="info">{message}</Alert>}
          {!pending ? <Stack direction="row" spacing={1}>{allowedFulfillmentActions(order).map(action=><Button key={action} disabled={busy || detail.loading} variant="outlined" onClick={()=>setPending(action)}>{titles[action]}</Button>)}</Stack> : <Alert severity="warning">Confirm: {titles[pending]}. This changes inventory/order state, not payment.<Stack direction="row"><Button disabled={busy} onClick={()=>setPending(null)}>Back</Button><Button disabled={busy || !allowedFulfillmentActions(order).includes(pending)} onClick={()=>void perform()}>Confirm {titles[pending]}</Button></Stack></Alert>}
        </Stack>}
      </DialogContent><DialogActions><Button disabled={busy} onClick={()=>{setSelected(null);setPending(null);}}>Close</Button></DialogActions>
    </Dialog>
  </Box>;
};
export default withAdminLayout(AdminOrders);
