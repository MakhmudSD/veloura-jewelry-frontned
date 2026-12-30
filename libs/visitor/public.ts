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
