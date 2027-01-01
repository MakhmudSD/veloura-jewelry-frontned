import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import withAdminLayout from '../../../libs/components/layout/LayoutAdmin';
import { REACT_APP_API_URL } from '../../../libs/config';
import { getJwtToken } from '../../../libs/auth';

type Entry={ at:string; route:string; referral:string; country:string|null; network:string|null };
type Result={enabled:boolean;events:Entry[]};
function Visitors() {
  const [result,setResult]=useState<Result|null>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [refresh,setRefresh]=useState(0);
  const [relay,setRelay]=useState<'unchecked'|'checking'|'verified'|'configuration'|'mismatch'|'unavailable'|'session'>('unchecked');
  const verifyRelay=async()=>{
    setRelay('checking');
    try {
      const token=getJwtToken(); if(!token) {setRelay('session');return;}
      const response=await fetch('/api/visitor-relay-status',{
        method:'POST',headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',
      });
      setRelay(response.status===204?'verified':response.status===409?'configuration':response.status===422?'mismatch':
        [401,403].includes(response.status)?'session':'unavailable');
    } catch {setRelay('unavailable');}
  };
  useEffect(()=>{
    const abort=new AbortController();
    setStatus('loading'); setResult(null);
    (async()=>{
      const token=getJwtToken();
      if (!token) throw new Error('No session');
      const response=await fetch(REACT_APP_API_URL.replace(/\/+$/,'')+'/visitor-activity/admin',{
        headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',signal:abort.signal,
      });
      if (!response.ok) throw new Error('Unavailable');
      const data:Result=await response.json();
      if (!Array.isArray(data.events)) throw new Error('Invalid data');
      if (!abort.signal.aborted) { setResult(data);setStatus('ready'); }
    })().catch(()=>{if(!abort.signal.aborted)setStatus('error');});
    return ()=>abort.abort();
  },[refresh]);
  return <Box sx={{p:{xs:1.5,md:3},minWidth:0}}>
    <Stack spacing={2}>
      <Box sx={{display:{xs:'block',md:'none'}}}><Button href="/_admin" size="small">Back to admin menu</Button></Box>
      <Typography component="h1" variant="h4">Visitor Activity</Typography>
      <Typography color="text.secondary">Recent anonymous public page observations. This is not a count of unique people or confirmed recruiter visits. Location is approximate and may reflect a VPN.</Typography>
      <Typography color="text.secondary">Only UTC minute, public route categories, coarse country, masked network and bounded referral sources are recorded for at most seven days. No names, full IP addresses, private pages or account activity.</Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap">
        <Button variant="outlined" disabled={status==='loading'} onClick={()=>setRefresh(n=>n+1)}>Refresh activity</Button>
        <Button variant="outlined" disabled={relay==='checking'} onClick={verifyRelay}>Verify relay (no recording)</Button>
      </Stack>
      <Alert severity={relay==='verified'?'success':relay==='unchecked'||relay==='checking'?'info':'warning'} role="status">
        {relay==='verified'?'Relay signing verified. This synthetic check records no visit; provider metadata and storage remain unverified.':
        relay==='checking'?'Checking relay…':relay==='configuration'?'Relay configuration is incomplete.':
        relay==='mismatch'?'Relay signing configuration does not match.':
        relay==='session'?'Admin authorization is required.':
        relay==='unavailable'?'Relay unavailable (backend may be sleeping); no event was created. Retry manually when ready.':
        'Relay not verified. A zero count does not prove zero traffic.'}
      </Alert>
      {status==='loading' && <Box role="status"><CircularProgress size={24}/> Loading observations…</Box>}
      {status==='error' && <Alert severity="warning">Activity is unavailable or your admin session expired. Refresh or sign in again.</Alert>}
      {status==='ready' && result && <>
        {!result.enabled && <Alert severity="info">Backend collection is disabled or not configured; no records are read while disabled.</Alert>}
        {result.events.length===0 ? <Alert severity="info">No records available. Collection does not reconstruct past visits.</Alert> :
          <TableContainer component={Paper} sx={{overflowX:'auto'}}><Table size="small" aria-label="Recent public visit observations">
            <TableHead><TableRow>{['Time (UTC)','Public page','Referral source','Country','Masked network'].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead>
            <TableBody>{result.events.map((e,i)=><TableRow key={e.at+'-'+i}>
              <TableCell>{new Date(e.at).toISOString().replace('T',' ').slice(0,16)}</TableCell><TableCell>{e.route}</TableCell>
              <TableCell>{e.referral}</TableCell><TableCell>{e.country??'Unknown'}</TableCell><TableCell>{e.network??'Unknown'}</TableCell>
            </TableRow>)}</TableBody>
          </Table></TableContainer>}
        <Typography variant="caption" color="text.secondary">Latest 100 retained observations. Best effort only: visits can be missed during backend cold starts, timeouts, rate/storage caps, navigation or privacy opt-out. No automatic retry or keepalive.</Typography>
      </>}
    </Stack>
  </Box>;
}
export default withAdminLayout(Visitors);
