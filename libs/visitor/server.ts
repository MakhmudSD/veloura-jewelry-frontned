import { isIP } from 'node:net';
import { createHmac } from 'node:crypto';
import { referrals, routes } from './public';

export function maskedNetwork(raw: unknown): string | null {
  if (typeof raw !== 'string' || isIP(raw) === 0) return null;
  if (isIP(raw) === 4) {
    const [a,b,c] = raw.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a===172 && b>=16 && b<=31)
      || (a===192 && b===168) || (a===169 && b===254) || (a===100 && b>=64 && b<=127)) return null;
    return [a,b,c,0].join('.')+'/24';
  }
  // Normalize IPv6 and keep only public global-unicast /48. No zone, mapped IPv4
  // or private addresses. Never retain the host portion.
  if (!/^[23][0-9a-f]{3}:/i.test(raw) || /^2002:/i.test(raw) || raw.includes('.')) return null;
  try {
    const normalized = new URL('http://['+raw+']').hostname.slice(1,-1);
    const halves = normalized.split('::');
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves.length===2 && halves[1] ? halves[1].split(':') : [];
    const all = halves.length===2 ? [...left,...Array(8-left.length-right.length).fill('0'),...right] : left;
    return all.slice(0,3).join(':')+'::/48';
  } catch { return null; }
}
export type Headers = Record<string,string|string[]|undefined>;
export function minimizeVisit(body: unknown, headers: Headers, trust: boolean, timestamp: number) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).sort().join(',')!=='referral,route') return null;
  const v=body as {route:string;referral:string};
  if (!routes.includes(v.route) || !referrals.includes(v.referral)) return null;
  const rawCountry=trust ? headers['x-vercel-ip-country'] : undefined;
  const country=typeof rawCountry==='string' && /^[A-Z]{2}$/.test(rawCountry) && !['XX','ZZ'].includes(rawCountry) ? rawCountry : null;
  const network=trust ? maskedNetwork(headers['x-vercel-forwarded-for']) : null;
  return {route:v.route,referral:v.referral,country,network,timestamp};
}
export function signVisit(v: NonNullable<ReturnType<typeof minimizeVisit>>, secret: string) {
  return createHmac('sha256',secret).update(JSON.stringify([v.route,v.referral,v.country,v.network,v.timestamp])).digest('hex');
}

// Fixed production backend; never forward an admin bearer token elsewhere.
export function verifiedBackendOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const url=new URL(raw);
    return url.origin==='https://veloura-api-rpx7.onrender.com' && !url.username && !url.password ? url.origin : null;
  } catch { return null; }
}
export function signRelayProbe(time: string, secret: string): string {
  return createHmac('sha256',secret).update('veloura-visitor-relay-v1:'+time).digest('hex');
}
