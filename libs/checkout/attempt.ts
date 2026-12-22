import { orderInput } from './order';
export type FrozenOrderRow = { productId: string; itemQuantity: number; itemPrice: number };
export type CheckoutAttempt = { memberId: string; requestId: string; input: FrozenOrderRow[] };
type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const key = (memberId: string) => `veloura:pendingDemoOrder:${memberId}`;
export function readAttempt(storage: AttemptStorage, memberId: string): CheckoutAttempt | null {
  const raw = storage.getItem(key(memberId));
  if (raw === null) return null;
  const value = JSON.parse(raw) as CheckoutAttempt;
  if (!value || value.memberId !== memberId || !UUID_V4.test(value.requestId) || !Array.isArray(value.input)) throw Error('Invalid saved checkout attempt');
  const rows = orderInput(value.input.map(row => ({ productId: row.productId, itemQuantity: row.itemQuantity, productPrice: row.itemPrice })));
  if (!rows) throw Error('Invalid saved order lines');
  return {memberId, requestId:value.requestId, input: rows};
}
export function beginAttempt(storage: AttemptStorage, memberId: string, input: FrozenOrderRow[], createId: () => string): CheckoutAttempt {
  if (readAttempt(storage, memberId)) throw Error('A previous order attempt must be resolved');
  const requestId = createId();
  if (!UUID_V4.test(requestId)) throw Error('Cannot generate safe request identifier');
  const attempt = {memberId, requestId, input};
  storage.setItem(key(memberId), JSON.stringify(attempt));
  return attempt;
}
export function clearAttempt(storage: AttemptStorage, memberId: string, requestId: string) {
  const existing = readAttempt(storage, memberId);
  if (!existing) return true;
  if (existing.requestId !== requestId) return false;
  storage.removeItem(key(memberId));
  return true;
}
export function sameCart(a: FrozenOrderRow[], b: FrozenOrderRow[] | null) {
  if (!b || a.length !== b.length) return false;
  const normalize = (rows: FrozenOrderRow[]) => JSON.stringify([...rows].sort((x,y)=>x.productId.localeCompare(y.productId)));
  return normalize(a) === normalize(b);
}
