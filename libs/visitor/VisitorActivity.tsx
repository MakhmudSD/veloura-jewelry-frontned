import { useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { publicVisitRoute, referralSource, tabMayCollect, rememberPrivateTab } from './public';

export default function VisitorActivity() {
  const router=useRouter();
  const previous=useRef<string>();
  useEffect(()=>{
    if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true') return;
    const onSessionChange=(event: StorageEvent)=>{
      if (event.key==='accessToken' && (event.oldValue || event.newValue)) {
        try { rememberPrivateTab(sessionStorage); } catch { /* unavailable */ }
      }
    };
    window.addEventListener('storage',onSessionChange);
    return ()=>window.removeEventListener('storage',onSessionChange);
  },[]);
  useEffect(()=>{
    if (!router.isReady || process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true') return;
    const route=publicVisitRoute(router.pathname);
    const last=previous.current;
    // Remember only the public template or a marker, not a raw private URL.
    previous.current=route ?? 'excluded';
    try {
      const gpc=(navigator as Navigator & {globalPrivacyControl?: boolean}).globalPrivacyControl;
      if (!tabMayCollect(Boolean(localStorage.getItem('accessToken')),sessionStorage,navigator.doNotTrack,gpc)) return;
      if (!route || route===last) return;
      const referral=last ? 'internal' : referralSource(document.referrer,window.location.origin);
      void fetch('/api/visitor-activity',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({route,referral}),keepalive:true}).catch(()=>undefined);
    } catch { /* privacy settings blocked storage: skip rather than guess */ }
  },[router.isReady,router.pathname]);
  if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true' || !publicVisitRoute(router.pathname)) return null;
  return <aside aria-label="Visitor privacy notice" style={{padding:'12px 16px',textAlign:'center',fontSize:'0.85rem'}}>
    Public browsing may be measured using short-lived, anonymous page categories, referral source, approximate country and masked network.
    No full IP addresses or account activity are retained. Some page visits may not be recorded (including sleeping backend, errors or traffic limits). Set Do Not Track or Global Privacy Control in your browser to opt out.
  </aside>;
}
