import moment from 'moment';
import React, { useState } from 'react';
import { NextPage } from 'next';
import { Alert, Pagination, Stack, Typography, Button, LinearProgress, Box } from '@mui/material';
import useDeviceDetect from '../../hooks/useDeviceDetect';
import { useMutation, useQuery, useReactiveVar } from '@apollo/client';
import { T } from '../../types/common';
import { userVar } from '../../../apollo/store';
import { useRouter } from 'next/router';
import { UPDATE_ORDER } from '../../../apollo/user/mutation';
import { GET_MY_ORDERS } from '../../../apollo/user/query';
import { sweetConfirmAlert, sweetErrorHandling, sweetTopSmallSuccessAlert } from '../../sweetAlert';
import { OrderInquiry } from '../../types/order/order.input';
import { Order } from '../../types/order/order';
import { OrderStatus } from '../../enums/order.enum';

import { fulfillmentLabel } from '../../checkout/fulfillment';
import { resolveImageUrl } from '../../config';
import {useEffect} from 'react';

const money = (n?: number, currency?: string) =>
  typeof n === 'number' ? `${currency ? currency + ' ' : ''}${n.toLocaleString()}` : '';

const getItems = (order: any) => (order?.orderItems || order?.items || []) as any[];

const titleFromOrder = (order: any) => {
  const items = getItems(order);
  const firstName =
    items?.[0]?.productData?.productTitle ||
    items?.[0]?.productName ||
    order?._id ||
    '—';
  const extra = Math.max(0, (items?.length || 0) - 1);
  return extra > 0 ? `${firstName} +${extra}` : firstName;
};

const deriveDisplayStatus = (status?: OrderStatus) => {
  switch (status) {
    case OrderStatus.PAUSE: return { label: 'Pending', effective: status, progress: 25 };
    case OrderStatus.PROCESS: return { label: 'Processing', effective: status, progress: 50 };
    case OrderStatus.FINISH: return { label: 'Completed', effective: status, progress: 100 };
    case OrderStatus.CANCEL: return { label: 'Cancelled', effective: status, progress: 0 };
    default: return { label: 'Status unavailable', effective: status, progress: 0 };
  }
};

const MyOrders: NextPage = ({ initialInput }: any) => {
  const device = useDeviceDetect();
  const [searchFilter, setSearchFilter] = useState<OrderInquiry>(initialInput);
  const [orders, setOrders] = useState<Order[]>([]);
  const user = useReactiveVar(userVar);
  const router = useRouter();

  const allowed = !!user?._id && user?.memberType === 'USER';

  /** APOLLO REQUESTS **/
  const [updateOrder] = useMutation(UPDATE_ORDER);

  const {
    loading: getOrdersLoading,
    data: getOrdersData,
    error: getOrdersError,
    refetch: getOrdersRefetch,
  } = useQuery(GET_MY_ORDERS, {
    fetchPolicy: 'network-only',
    skip: !allowed,
    variables: { input: searchFilter },
    notifyOnNetworkStatusChange: true,
  });

  useEffect(() => {
    if (getOrdersData?.getMyOrders) {
      setOrders(getOrdersData.getMyOrders);
    }
  }, [getOrdersData]);

  if (!allowed) return <Typography>Sign in with a customer account to view your orders.</Typography>;

  /** HANDLERS **/
  const paginationHandler = (e: T, value: number) => {
    setSearchFilter({ ...searchFilter, page: value });
  };

  const changeStatusHandler = (value: OrderStatus) => {
    setSearchFilter({ ...searchFilter, orderStatus: value, page: 1 });
  };

  const optimisticRemove = (id: string) => {
    const snapshot = orders;
    setOrders(prev => (prev || []).filter((o: any) => String(o?._id) !== String(id)));
    return snapshot;
  };

  const deleteOrderHandler = async (id: string) => {
    try {
      if (await sweetConfirmAlert('Are you sure you want to delete this order?')) {
        const snapshot = optimisticRemove(id);
        try {
          await updateOrder({ variables: { input: { orderId: id, orderStatus: OrderStatus.DELETE } } });
          await sweetTopSmallSuccessAlert('Order deleted successfully!');
          await getOrdersRefetch({ input: searchFilter }); 
        } catch (err: any) {
          setOrders(snapshot); 
          throw err;
        }
      }
    } catch (err: any) {
      await sweetErrorHandling(err);
    }
  };

  const cancelOrderHandler = async (id: string) => {
    try {
      if (await sweetConfirmAlert('Cancel this order?')) {
        const snapshot = optimisticRemove(id);
        try {
          await updateOrder({ variables: { input: { orderId: id, orderStatus: OrderStatus.CANCEL } } });
          await sweetTopSmallSuccessAlert('Order cancelled.');
          await getOrdersRefetch({ input: searchFilter }); 
        } catch (err: any) {
          setOrders(snapshot); 
          throw err;
        }
      }
    } catch (err: any) {
      await sweetErrorHandling(err);
    }
  };


  const EXCLUDED = new Set([OrderStatus.DELETE]);

  const matchesActiveTab = (o: any) => {
    if (!o) return false;
    if (EXCLUDED.has(o?.orderStatus)) return false;

    const tab = searchFilter?.orderStatus;
    if (!tab) return true;

    const eff = deriveDisplayStatus(o?.orderStatus).effective;

    if (tab === OrderStatus.PROCESS) {
      return (
        o?.orderStatus === OrderStatus.PROCESS ||
        o?.orderStatus === OrderStatus.PAUSE ||
        eff === OrderStatus.PROCESS ||
        eff === OrderStatus.PAUSE
      );
    }
    if (tab === OrderStatus.FINISH) {
      return [OrderStatus.FINISH, OrderStatus.CANCEL].includes(o?.orderStatus);
    }
    return o?.orderStatus === tab || eff === tab;
  };

  const filteredOrders = (orders || []).filter(matchesActiveTab);



  if (device === 'mobile') {
    return <Stack spacing={2} sx={{p:2}}>
      <Typography variant="h5">My Orders</Typography>
      <Alert severity="info">Demo order records. No payment was made.</Alert>
      <Stack direction="row"><Button onClick={() => changeStatusHandler(OrderStatus.PROCESS)}>Pending / processing</Button><Button onClick={() => changeStatusHandler(OrderStatus.FINISH)}>Completed / cancelled</Button></Stack>
      {getOrdersLoading ? <Typography>Loading orders…</Typography> : getOrdersError ? <Alert severity="warning">Orders could not be loaded. <Button onClick={() => void getOrdersRefetch()}>Try again</Button></Alert> : !filteredOrders.length ? <Typography>No orders on this page.</Typography> : filteredOrders.map(order => <Stack key={order._id} sx={{border:'1px solid #ddd',p:2}} spacing={1}>
        <Typography>{titleFromOrder(order)}</Typography><Typography>Order reference: {order._id}</Typography><Typography>{fulfillmentLabel(order)}</Typography><Typography>₩{order.orderTotal?.toLocaleString()}</Typography>
        {(order.orderStatus === OrderStatus.PAUSE || order.orderStatus === OrderStatus.PROCESS) && <Button onClick={() => void cancelOrderHandler(order._id)}>Cancel</Button>}
        {(order.orderStatus === OrderStatus.FINISH || order.orderStatus === OrderStatus.CANCEL) && <Button color="error" onClick={() => void deleteOrderHandler(order._id)}>Delete</Button>}
      </Stack>)}
      <Stack direction="row"><Button disabled={searchFilter.page<=1||getOrdersLoading} onClick={()=>setSearchFilter(prev=>({...prev,page:prev.page-1}))}>Previous</Button><Typography>Page {searchFilter.page}</Typography><Button disabled={orders.length<(searchFilter.limit||5)||getOrdersLoading} onClick={()=>setSearchFilter(prev=>({...prev,page:prev.page+1}))}>Next</Button></Stack>
    </Stack>;
  }

  return (
    <div id="my-order-page">
      <Stack className="main-title-box">
        <Stack className="right-box">
          <Typography className="main-title">My Orders</Typography>
          <Typography className="sub-title">We are glad to see you again!</Typography>
        </Stack>
      </Stack>

      <Stack className="order-list-box">
        {/* Tabs */}
        <Stack className="tab-name-box">
          <Typography
            onClick={() => changeStatusHandler(OrderStatus.PROCESS)}
            className={searchFilter.orderStatus === OrderStatus.PROCESS ? 'active-tab-name' : 'tab-name'}
          >
            Pending / processing
          </Typography>
          <Typography
            onClick={() => changeStatusHandler(OrderStatus.FINISH)}
            className={searchFilter.orderStatus === OrderStatus.FINISH ? 'active-tab-name' : 'tab-name'}
          >
            Completed / cancelled
          </Typography>
        </Stack>

        <Stack className="list-box">
          {/* Headers: Order | Total | Status | Executed */}
          <Stack className="listing-title-box">
            <Typography className="title-text">Order</Typography>
            <Typography className="title-text">Total</Typography>
            <Typography className="title-text">Status</Typography>
            <Typography className="title-text">Order Executed</Typography>
          </Stack>

          {/* Rows */}
          {getOrdersLoading ? <Typography>Loading orders…</Typography> : getOrdersError ? <Alert severity="warning">Orders could not be loaded. <Button onClick={()=>void getOrdersRefetch()}>Try again</Button></Alert> : filteredOrders?.length === 0 ? (
            <div className={'no-data'}>
              <img src="/img/icons/icoAlert.svg" alt="" />
              <p>No matching orders on this page.</p>
            </div>
          ) : (
            filteredOrders.map((order: any) => {
              const items = getItems(order);
              const executed = order?.createdAt ? moment(order.createdAt).format('YYYY-MM-DD HH:mm') : '—';
              const { label, effective, progress } = deriveDisplayStatus(order?.orderStatus);

              const itemsTotal = items.reduce((sum: number, it: any) => {
                const price = typeof it?.itemPrice === 'number' ? it.itemPrice : 0;
                const qty = typeof it?.itemQuantity === 'number' ? it.itemQuantity : 0;
                return sum + price * qty;
              }, 0);
              const delivery = typeof order?.orderDelivery === 'number' ? order.orderDelivery : 0;
              const computedTotal = itemsTotal + delivery;
              const shownTotal = typeof order?.orderTotal === 'number' ? order.orderTotal : computedTotal;
              const totalLine = `Total: ${money(shownTotal, order?.currency)} (${money(itemsTotal, order?.currency)} + ${money(delivery, order?.currency)})`;

              return (
                <Stack key={order?._id} className="order-row">
                  {/* Column 1: Items */}
                  <Stack className="row-text">
                    <Typography>{titleFromOrder(order)}</Typography>

                    <Stack className="order-items-inline" sx={{ gap: 12, mt: 1 }}>
                      {items.map((it: any, idx: number) => {
                        const thumb = it?.productData?.productImages?.[0] || '/img/product/no-image.png';
                        const src = resolveImageUrl(thumb, '/img/product/no-image.png');
                        const title = it?.productData?.productTitle || '—';
                        const qty = it?.itemQuantity ?? 0;
                        const price = it?.itemPrice;

                        const goDetail = () =>
                          router.push({ pathname: '/product/detail', query: { id: it?.productId } });

                        return (
                          <Stack key={it?._id ?? `${order?._id}-${idx}`} direction="row" alignItems="center" className="order-item-row">
                            <Box
                              component="img"
                              src={src}
                              alt={title}
                              className="item-thumb"
                              onClick={goDetail}
                            />
                            <Stack className="item-info" onClick={goDetail}>
                              <Typography className="item-title" title={title}>
                                {title}
                              </Typography>
                              <Stack direction="row" className="item-meta">
                                <Typography className="item-qty">x{qty}</Typography>
                                <Typography className="item-price">{money(price, order?.currency)} =</Typography>
                                <Typography className="item-subtotal">
                                  {typeof price === 'number' ? money(price * qty, order?.currency) : ''}
                                </Typography>
                              </Stack>
                            </Stack>
                          </Stack>
                        );
                      })}
                    </Stack>
                  </Stack>

                  {/* Column 2: Total + actions */}
                  <Stack className="row-text total-actions" sx={{ gap: 8 }}>
                    <Typography className="total-line">{totalLine}</Typography>

                    <Stack direction="row" className="row-actions" spacing={1}>
                    {(effective === OrderStatus.PROCESS || effective === OrderStatus.PAUSE) && (
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => cancelOrderHandler(order?._id as string)}
                      >
                        Cancel
                      </Button>
                    )}

                      {/* Delete only in FINISH */}
                      {(effective === OrderStatus.FINISH || effective === OrderStatus.CANCEL) && (
                        <>
                          <Typography className="arrived-msg">{effective === OrderStatus.CANCEL ? 'Order cancelled' : 'Order completed'}</Typography>
                          <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            onClick={() => deleteOrderHandler(order?._id as string)}
                          >
                            Delete
                          </Button>
                        </>
                      )}
                    </Stack>
                  </Stack>

                  {/* Column 3: Status + progress */}
                  <Stack className="row-text status" sx={{ minWidth: 160 }}>
                    <Typography>{fulfillmentLabel(order)}</Typography>
                    <LinearProgress variant="determinate" value={progress} sx={{ mt: 1 }} />
                  </Stack>

                  {/* Column 4: Executed (small) */}
                  <Typography className="row-text order-executed">
                    <span>{executed}</span>
                  </Typography>
                </Stack>
              );
            })
          )}

          <Stack className="pagination-config" direction="row" spacing={2} alignItems="center">
            <Button disabled={searchFilter.page <= 1 || getOrdersLoading} onClick={()=>setSearchFilter(prev=>({...prev,page:prev.page-1}))}>Previous</Button>
            <Typography>Page {searchFilter.page}</Typography>
            <Button disabled={orders.length < (searchFilter.limit || 5) || getOrdersLoading} onClick={()=>setSearchFilter(prev=>({...prev,page:prev.page+1}))}>Next</Button>
          </Stack>
        </Stack>
      </Stack>
    </div>
  );
};

MyOrders.defaultProps = {
  initialInput: {
    page: 1,
    limit: 5,
    orderStatus: 'PROCESS',
  },
};

export default MyOrders;
