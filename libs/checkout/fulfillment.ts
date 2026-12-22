export type InventoryState = 'NONE' | 'RESERVED' | 'CONSUMED' | 'RELEASED';
export type Action = 'process' | 'finish' | 'cancel';
export type FulfillmentRow = { _id: string; orderStatus: string; inventoryState?: InventoryState | null };
export function allowedFulfillmentActions(order: FulfillmentRow): Action[] {
  if (order.orderStatus === 'PAUSE' && (order.inventoryState == null || order.inventoryState === 'NONE')) return ['process', 'cancel'];
  if (order.orderStatus === 'PROCESS') return order.inventoryState === 'RESERVED' ? ['finish','cancel'] : ['cancel'];
  return [];
}
export function fulfillmentLabel(order: FulfillmentRow): string {
  if (order.orderStatus === 'PAUSE') return 'Pending request (not reserved)';
  if (order.orderStatus === 'PROCESS') return order.inventoryState === 'RESERVED' ? 'Processing (stock reserved)' : 'Legacy processing (reservation unverified)';
  if (order.orderStatus === 'FINISH') return 'Completed';
  if (order.orderStatus === 'CANCEL') return 'Cancelled';
  return order.orderStatus;
}
export function availableStock(product: {productStatus?: string; productStock?: number} | null | undefined): number {
  return product?.productStatus === 'AVAILABLE' && Number.isSafeInteger(product.productStock) && (product.productStock ?? 0)>0 ? product.productStock! : 0;
}
export function canAddToCart(product: {productStatus?:string;productStock?:number}, current: number, quantity: number): boolean {
  return Number.isSafeInteger(current) && current>=0 && Number.isSafeInteger(quantity) && quantity>0 && current+quantity<=Math.min(99,availableStock(product));
}
export function validAvailableStockInput(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647;
}
