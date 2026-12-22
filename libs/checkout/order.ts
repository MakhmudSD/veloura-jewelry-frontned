type BasketRow = { productId: string; itemQuantity: number; productPrice: number };
export function orderInput(rows: BasketRow[]) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) return null;
  const ids = new Set<string>();
  const output = [];
  for (const row of rows) {
    if (!row || typeof row.productId !== 'string' || !row.productId.trim() || ids.has(row.productId) ||
        !Number.isSafeInteger(row.itemQuantity) || row.itemQuantity < 1 || row.itemQuantity > 100 ||
        !Number.isFinite(row.productPrice) || row.productPrice <= 0) return null;
    ids.add(row.productId);
    output.push({ productId: row.productId, itemQuantity: row.itemQuantity, itemPrice: row.productPrice });
  }
  return output;
}

export function confirmedOrder(value: unknown): { orderId: string; total: number } | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as { _id?: unknown; orderTotal?: unknown };
  return typeof row._id === 'string' && !!row._id.trim() &&
    typeof row.orderTotal === 'number' && Number.isFinite(row.orderTotal) && row.orderTotal >= 0
    ? { orderId: row._id, total: row.orderTotal } : null;
}
