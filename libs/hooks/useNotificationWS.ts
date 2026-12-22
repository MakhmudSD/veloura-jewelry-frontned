import { useEffect, useRef, useState } from 'react';
import { REACT_APP_API_GRAPHQL_URL, REACT_APP_API_WS } from '../config';
import { notificationSocketUrl, NotificationState, startNotificationSession } from '../notifications/session';

export function useNotificationWS({ userId, token, onPing }: {
  userId?: string;
  token?: string;
  onPing: () => void;
}) {
  const [status, setStatus] = useState<NotificationState>('unavailable');
  const refreshRef = useRef(onPing);
  useEffect(() => { refreshRef.current = onPing; }, [onPing]);

  useEffect(() => {
    if (!userId || !token) { setStatus('unavailable'); return; }
    const url = notificationSocketUrl(REACT_APP_API_WS || REACT_APP_API_GRAPHQL_URL, window.location.protocol);
    if (!url) { setStatus('unavailable'); return; }

    let stop: (() => void) | undefined;
    let denied = false;
    const start = () => {
      if (stop || denied || document.hidden) return;
      stop = startNotificationSession({
        url, token,
        createSocket: (socketUrl) => new WebSocket(socketUrl),
        onState: (next) => { if (next === 'unauthorized') denied = true; setStatus(next); },
        onRefresh: () => refreshRef.current(),
        isVisible: () => !document.hidden,
      });
    };
    const visibility = () => {
      if (document.hidden) {
        stop?.(); stop = undefined;
        if (!denied) setStatus('unavailable');
      } else start();
    };
    start();
    document.addEventListener('visibilitychange', visibility);
    return () => { document.removeEventListener('visibilitychange', visibility); stop?.(); };
  }, [userId, token]);

  return status;
}
