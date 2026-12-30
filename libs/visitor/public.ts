// Next route templates only; never send raw paths, search terms, IDs or account routes.
const paths: Record<string,string> = {
  '/':'home', '/product':'catalog', '/product/detail':'product', '/store':'stores',
  '/store/detail':'store', '/community':'community', '/community/detail':'article',
};
export const routes = Object.values(paths);
export const referrals = ['direct-or-hidden','internal','github.com','linkedin.com','google.com','bing.com','mail.google.com','other-external'];
export function publicVisitRoute(pathname: string): string | undefined { return Object.prototype.hasOwnProperty.call(paths,pathname) ? paths[pathname] : undefined; }
export function referralSource(value: string, origin: string) {
  if (!value) return 'direct-or-hidden';
  try {
    const url = new URL(value);
    if (!['https:','http:'].includes(url.protocol) || url.username || url.password) return 'direct-or-hidden';
    if (url.origin === origin) return 'internal';
    // Bounded canonical sources, not arbitrary user-defined subdomains or URL paths.
    for (const known of ['mail.google.com','github.com','linkedin.com','google.com','bing.com']) {
      if (url.hostname === known || url.hostname === 'www.'+known) return known;
    }
    return 'other-external';
  } catch { return 'direct-or-hidden'; }
}
export function shouldCollect(hasToken: boolean, dnt: unknown, gpc: unknown) {
  return !hasToken && dnt !== '1' && dnt !== 'yes' && gpc !== true;
}

// Anonymous measurements must not record a post-logout or expired session reload.
export const PRIVATE_TAB_KEY = 'veloura:visitor-private-tab';
export function rememberPrivateTab(storage: Pick<Storage,'setItem'>) {
  try { storage.setItem(PRIVATE_TAB_KEY,'1'); } catch { /* blocked storage suppresses capture */ }
}
export function tabMayCollect(hasToken: boolean, storage: Pick<Storage,'getItem'|'setItem'>, dnt: unknown, gpc: unknown) {
  try {
    if (hasToken) { rememberPrivateTab(storage); return false; }
    return storage.getItem(PRIVATE_TAB_KEY) !== '1' && shouldCollect(false,dnt,gpc);
  } catch { return false; }
}


// One outstanding observation at a time. A subsequent genuine navigation may
// carry the original bounded source only after a proven pre-forward refusal.
// A timeout, lost acknowledgement or other uncertain outcome consumes it:
// the backend may already have stored that observation. No retry or identifiers.
export const VISITOR_NOT_FORWARDED_HEADER = 'x-visitor-not-forwarded';
export type VisitDispatchOutcome = 'not-forwarded' | 'consume';
export function visitDispatchOutcome(response: Pick<Response,'status'|'headers'>): VisitDispatchOutcome {
  // Only our relay marks a local budget/config refusal before it forwards.
  // Generic errors (including a 429 or 503 from upstream) never prove non-write.
  return (response.status === 429 || response.status === 503)
    && response.headers.get(VISITOR_NOT_FORWARDED_HEADER) === '1' ? 'not-forwarded' : 'consume';
}
export function createVisitObserver(options: {
  mayCollect: () => boolean;
  firstReferral: () => string;
  send: (visit: {route: string; referral: string}) => Promise<VisitDispatchOutcome>;
}) {
  let previous: string | undefined;
  let first: string | undefined;
  let pending: string | undefined;
  let sending = false;
  let stopped = false;

  function suppress() {
    previous ??= 'excluded';
    first = undefined;
    pending = undefined;
  }
  function stop() { stopped = true; suppress(); }
  function eligible() {
    try { return !stopped && options.mayCollect(); } catch { return false; }
  }
  async function drain(): Promise<void> {
    if (sending || !pending) return;
    if (!eligible()) { stop(); return; }
    const route = pending;
    pending = undefined;
    sending = true;
    const referral = first ?? 'internal';
    try {
      // Do not reuse the entry source after dispatch unless an explicit
      // pre-forward refusal proves the backend could not have stored it.
      if (await options.send({route, referral}) !== 'not-forwarded') first = undefined;
    } catch { first = undefined; /* ambiguous dispatch, never repeat the failed page */ }
    finally {
      sending = false;
      // At most the latest genuine route transition can be pending, and only
      // if still eligible. Never schedule a retry or a background wakeup.
      if (pending) void drain();
    }
  }
  function observe(pathname: string) {
    const route = publicVisitRoute(pathname);
    const last = previous;
    previous = route ?? 'excluded';
    if (!eligible()) { stop(); return; }
    if (!route) { suppress(); return; }
    if (route === last) return;
    if (!last) {
      try {
        const source = options.firstReferral();
        first = referrals.includes(source) ? source : 'direct-or-hidden';
      } catch { first = 'direct-or-hidden'; }
    }
    pending = route;
    void drain();
  }
  return {observe, suppress, stop};
}
