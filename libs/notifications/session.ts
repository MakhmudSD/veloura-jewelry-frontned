/** Notification transport. A token is sent only in the authenticated first frame, never in a URL. */
export type NotificationState = 'connecting' | 'live' | 'unavailable' | 'unauthorized';

export function notificationSocketUrl(configured: string, pageProtocol: string): string | null {
  try {
    const url = new URL(configured);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol === 'https:') url.protocol = 'wss:';
    if (url.protocol === 'http:') url.protocol = 'ws:';
    if (url.protocol !== 'wss:' && url.protocol !== 'ws:') return null;
    if (pageProtocol === 'https:' && url.protocol !== 'wss:') return null;
    url.pathname = '/ws';
    return url.toString();
  } catch { return null; }
}

type Socket = Pick<WebSocket, 'readyState' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onerror' | 'onclose'>;
type Timer = ReturnType<typeof setTimeout>;
type Options = {
  url: string;
  token: string;
  createSocket: (url: string) => Socket;
  onState: (state: NotificationState) => void;
  onRefresh: () => void;
  isVisible: () => boolean;
};

export function startNotificationSession(options: Options): () => void {
  let stopped = false;
  let attempts = 0;
  let socket: Socket | null = null;
  let retry: Timer | undefined;
  let deadline: Timer | undefined;
  let heartbeat: Timer | undefined;
  let refresh: Timer | undefined;
  let authenticated = false;

  const clearTimers = () => {
    if (deadline !== undefined) clearTimeout(deadline);
    if (heartbeat !== undefined) clearInterval(heartbeat);
    if (refresh !== undefined) clearTimeout(refresh);
    deadline = heartbeat = refresh = undefined;
  };

  const queueRefresh = () => {
    if (!options.isVisible() || refresh !== undefined) return;
    refresh = setTimeout(() => {
      refresh = undefined;
      if (!stopped && authenticated && options.isVisible()) options.onRefresh();
    }, 1000);
  };

  const disconnect = (sock: Socket, code: number) => {
    if (stopped || socket !== sock) return;
    clearTimers();
    authenticated = false;
    socket = null;
    options.onState(code === 1008 ? 'unauthorized' : 'unavailable');
    if (code === 1000 || code === 1008 || attempts >= 4 || !options.isVisible()) return;
    // Four total attempts; no persistent background reconnect/poll storm.
    retry = setTimeout(connect, 1000 * Math.pow(2, attempts - 1));
  };

  const connect = () => {
    if (stopped || !options.token || !options.isVisible()) {
      if (!stopped) options.onState('unavailable');
      return;
    }
    attempts++;
    options.onState('connecting');
    let sock: Socket;
    try { sock = options.createSocket(options.url); }
    catch { options.onState('unavailable'); return; }
    socket = sock;
    const current = () => !stopped && socket === sock;
    deadline = setTimeout(() => {
      if (!current() || authenticated) return;
      disconnect(sock, 4000);
      try { sock.close(4000, 'authentication timeout'); } catch {}
    }, 5000);
    sock.onopen = () => {
      if (!current()) return;
      try { sock.send(JSON.stringify({ kind: 'authenticate', token: options.token })); }
      catch { disconnect(sock, 4000); try { sock.close(); } catch {} }
    };
    sock.onmessage = (event) => {
      if (!current() || typeof event.data !== 'string') return;
      let message: { kind?: string };
      try { message = JSON.parse(event.data); } catch { return; }
      if (!authenticated) {
        if (message?.kind !== 'authenticated') return;
        authenticated = true;
        if (deadline !== undefined) clearTimeout(deadline);
        deadline = undefined;
        options.onState('live');
        queueRefresh(); // reconcile missed notifications once on successful handshake
        heartbeat = setInterval(() => {
          if (current() && authenticated && options.isVisible() && sock.readyState === 1) {
            try { sock.send(JSON.stringify({ kind: 'ping' })); } catch {}
          }
        }, 25000);
        return;
      }
      if (message?.kind === 'notification:new') queueRefresh();
    };
    sock.onerror = () => { /* close/timeout owns retry */ };
    sock.onclose = (event) => disconnect(sock, event.code);
  };

  if (options.token && options.url) connect();
  else options.onState('unavailable');

  return () => {
    stopped = true;
    clearTimers();
    if (retry !== undefined) clearTimeout(retry);
    const sock = socket;
    socket = null;
    if (sock) {
      sock.onopen = sock.onmessage = sock.onerror = sock.onclose = null;
      try { sock.close(1000, 'session ended'); } catch {}
    }
  };
}
