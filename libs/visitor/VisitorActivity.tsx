import { useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { createVisitObserver, publicVisitRoute, referralSource, tabMayCollect, rememberPrivateTab, visitDispatchOutcome } from './public';

export default function VisitorActivity() {
  const router=useRouter();
  const observer=useRef<ReturnType<typeof createVisitObserver>>();
  if (!observer.current) observer.current=createVisitObserver({
    mayCollect:()=>{
      if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true') return false;
      const gpc=(navigator as Navigator & {globalPrivacyControl?: boolean}).globalPrivacyControl;
      return tabMayCollect(Boolean(localStorage.getItem('accessToken')),sessionStorage,navigator.doNotTrack,gpc);
    },
    firstReferral:()=>referralSource(document.referrer,window.location.origin),
    send:async visit=>{
      const response=await fetch('/api/visitor-activity',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json'},
        body:JSON.stringify(visit),keepalive:true});
      return visitDispatchOutcome(response);
    },
  });
  useEffect(()=>{
    if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true') return;
    const onSessionChange=(event: StorageEvent)=>{
      if (event.key==='accessToken' && (event.oldValue || event.newValue)) {
        try { rememberPrivateTab(sessionStorage); } catch { /* unavailable */ }
        observer.current?.stop();
      }
    };
    window.addEventListener('storage',onSessionChange);
    return ()=>{ window.removeEventListener('storage',onSessionChange); observer.current?.suppress(); };
  },[]);
  useEffect(()=>{
    if (!router.isReady || process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true') return;
    observer.current?.observe(router.pathname);
  },[router.isReady,router.pathname]);
  if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true' || !publicVisitRoute(router.pathname)) return null;
  return <aside aria-label="Visitor privacy notice" style={{padding:'12px 16px',textAlign:'center',fontSize:'0.85rem'}}>
    Public browsing may be measured using short-lived, anonymous page categories, referral source, approximate country and masked network.
    No full IP addresses or account activity are retained. Some page visits may not be recorded (including sleeping backend, errors or traffic limits). Set Do Not Track or Global Privacy Control in your browser to opt out.
  </aside>;
}
