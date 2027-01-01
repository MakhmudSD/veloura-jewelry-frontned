import type { NextApiRequest, NextApiResponse } from 'next';
import { minimizeVisit, signVisit, verifiedBackendOrigin } from '../../libs/visitor/server';
import { VISITOR_NOT_FORWARDED_HEADER } from '../../libs/visitor/public';

export const config = { api: { bodyParser: { sizeLimit: '2kb' } } };
const origin = 'https://veloura-next-bay.vercel.app';
let minute = -1, requests = 0;
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control','no-store');
  const secret = process.env.VISITOR_ACTIVITY_SECRET;
  // Never collect development/preview traffic or silently enable this feature.
  if (process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED !== 'true' || process.env.VERCEL !== '1'
      || process.env.VERCEL_ENV !== 'production' || !secret || secret.length < 32) return res.status(404).end();
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== origin || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return res.status(403).end();
  if (req.headers.dnt === '1' || req.headers['sec-gpc'] === '1') return res.status(204).end();
  if (req.headers.authorization || req.headers.cookie) return res.status(204).end();
  if (typeof req.headers['content-type'] !== 'string' || !/^application\/json(?:;|$)/i.test(req.headers['content-type'])) return res.status(415).end();
  const now = Date.now();
  const current = Math.floor(now/60000);
  if (current !== minute) { minute = current; requests=0; }

  // The platform-controlled header contract must be confirmed in a synthetic deployment
  // test before opt-in. Direct backend requests never determine location.
  const visit = minimizeVisit(req.body, req.headers, process.env.VISITOR_ACTIVITY_TRUST_VERCEL_HEADERS === 'true', now);
  if (!visit) return res.status(400).end();
  // The static signal is set exclusively before forwarding. A backend 429,
  // timeout, or lost response cannot establish that no write occurred.
  if (++requests > 20) {
    res.setHeader(VISITOR_NOT_FORWARDED_HEADER,'1');
    return res.status(429).end();
  }
  try {
    const backend = verifiedBackendOrigin(process.env.NEXT_PUBLIC_API_URL ?? process.env.REACT_APP_API_URL);
    if (!backend) {
      res.setHeader(VISITOR_NOT_FORWARDED_HEADER,'1');
      return res.status(503).end();
    }
    const response = await fetch(new URL('/visitor-activity/record',backend), {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(2500),
      headers:{'Content-Type':'application/json','x-visitor-signature':signVisit(visit,secret)},
      body:JSON.stringify(visit),
    });
    return res.status(response.ok ? 204 : response.status === 429 ? 429 : 503).end();
  } catch { return res.status(503).end(); }
}
