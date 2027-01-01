import type { NextApiRequest, NextApiResponse } from 'next';
import { signRelayProbe, verifiedBackendOrigin } from '../../libs/visitor/server';
const origin='https://veloura-next-bay.vercel.app';
// Explicit admin-triggered, authenticated, write-free diagnostic; no polling/keepalive.
export default async function handler(req:NextApiRequest,res:NextApiResponse) {
  res.setHeader('Cache-Control','no-store');
  if (process.env.VERCEL!=='1'||process.env.VERCEL_ENV!=='production') return res.status(404).end();
  if (req.method!=='POST') return res.status(405).end();
  if (req.headers.origin!==origin||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')) return res.status(403).end();
  const authorization=req.headers.authorization;
  if (typeof authorization!=='string'||!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)) return res.status(401).end();
  const key=process.env.VISITOR_ACTIVITY_SECRET;
  const backend=verifiedBackendOrigin(process.env.NEXT_PUBLIC_API_URL??process.env.REACT_APP_API_URL);
  if (!key||key.length<32||!backend) return res.status(409).end();
  try {
    const time=String(Date.now());
    const response=await fetch(new URL('/visitor-activity/admin/relay',backend),{
      method:'GET',redirect:'error',signal:AbortSignal.timeout(2500),cache:'no-store',
      headers:{Authorization:authorization,'x-visitor-probe-time':time,'x-visitor-signature':signRelayProbe(time,key)},
    });
    return res.status([204,401,403,409,422].includes(response.status)?response.status:503).end();
  } catch { return res.status(503).end(); }
}
