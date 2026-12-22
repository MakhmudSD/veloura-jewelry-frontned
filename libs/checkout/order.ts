type BasketRow = { productId: string; itemQuantity: number; productPrice: number };
export function orderInput(rows: BasketRow[]) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 50) return null;
  const ids = new Set<string>();
  const output = [];
  for (const row of rows) {
    if (!row || typeof row.productId !== 'string' || !row.productId.trim() || ids.has(row.productId) ||
        !Number.isSafeInteger(row.itemQuantity) || row.itemQuantity < 1 || row.itemQuantity > 99 ||
        !Number.isSafeInteger(row.productPrice) || row.productPrice < 0) return null;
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

/** Only explicit, known pre-write backend rejections permit editing and retrying.
 * No response / 5xx / unknown errors are ambiguous; recovery is My Orders. */
export function isConfirmedOrderRejection(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const failure = error as {
    graphQLErrors?: unknown[];
    networkError?: { statusCode?: number; result?: { errors?: unknown[] } };
  };
  let errors = failure.graphQLErrors;
  if (failure.networkError) {
    const status = failure.networkError.statusCode;
    if (typeof status !== 'number' || ![400,401,403,409,422].includes(status)) return false;
    errors = failure.networkError.result?.errors;
  }
  const codes = new Set(['BAD_REQUEST', 'UNAUTHENTICATED', 'FORBIDDEN', 'BAD_USER_INPUT', 'GRAPHQL_VALIDATION_FAILED', 'GRAPHQL_PARSE_FAILED']);
  return Array.isArray(errors) && errors.length > 0 && errors.every(entry => {
    if (!entry || typeof entry !== 'object') return false;
    const issue = entry as { code?: string; extensions?: { code?: string } };
    return codes.has(issue.extensions?.code ?? issue.code ?? '');
  });
}

/** Server-confirmed durable resolution. Any unexpected response shape is unknown. */
export function confirmedAttemptResolution(value: unknown): {status:'ABANDONED'} | {status:'COMMITTED';receipt:{orderId:string;total:number}} | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as {status?:unknown;order?:unknown};
  if (row.status === 'ABANDONED' && row.order === null) return {status:'ABANDONED'};
  if (row.status === 'COMMITTED') {
    const receipt = confirmedOrder(row.order);
    if (receipt) return {status:'COMMITTED',receipt};
  }
  return null;
}
/** Late responses may reconcile their own saved request, never mutate another session's UI. */
export function currentCheckoutSession(memberId: string, mounted: boolean, user: {_id?:string;memberType?:string}): boolean {
  return mounted && user._id === memberId && user.memberType === 'USER';
}
