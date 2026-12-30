# Visitor Activity (local candidate; off by default)

The Admin menu now contains Visitor Activity → List (/_admin/visitors).
It shows up to 100 recent anonymous public page observations, UTC minute,
route category, bounded referral source, coarse country and masked network.
Counts are not unique people, verified employers, reasons for a visit or proof
of identity. No full IP, individual identifier, device fingerprint, user agent,
raw URL, query string, checkout/member data, cookie or account event is retained
by this collector. The existing hosting provider may independently keep logs.
DNT/GPC, authenticated sessions and inaccessible browser storage suppress collection. A one-bit tab marker prevents signout/reload, expired-session and subsequent public-page observations in that previously authenticated tab; no tracking ID is stored.
Page categories are deliberately coarse; transitions within the same category
may not generate another observation. Bot/curl traffic can still be present.

## Release gates (no live changes yet)

- Review backend and frontend together; verify the existing auth/RolesGuard
  denies non-admin access and the database TTL index actually exists on
  the new portfolio visit collection. Do not enable a paid service.
- Only approved production canonical origin is accepted; previews are excluded.
  Create a **separate** high-entropy server-only shared secret (32+ characters)
  as VISITOR_ACTIVITY_SECRET on both servers through protected settings; never
  expose it in NEXT_PUBLIC_ variables. Do not reuse login or database secrets.
- Frontend server sends minimized, signed events only to the existing configured
  HTTPS Render API. Backend accepts only valid fresh signatures; direct requests
  cannot assert network/country. No new provider or paid model API.
- Keep backend VISITOR_ACTIVITY_ENABLED=false and NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED=false until both releases pass and
  the user approves actual collection and privacy disclosure. Admin may explicitly use Verify relay (no recording) while OFF to test signing configuration; incomplete settings, mismatch and unreachable backend are distinct diagnostics, zero observations are not proof of zero traffic. This probe is RBAC-protected, writes nothing, does not verify header trust or DB activation, and forwards bearer tokens only to the fixed existing Render HTTPS origin. A public fetch
  goes to the existing Vercel project's Next API route; usage counts against
  included platform quotas. Monitor, don't upgrade. If quotas/DB are uncertain,
  keep it disabled.
- Keep VISITOR_ACTIVITY_TRUST_VERCEL_HEADERS=false until the deployed function
  is tested on a synthetic non-sensitive request, confirms the Vercel-owned
  replacement header and disallows spoofed/malformed values. Official
  https://vercel.com/docs/headers/request-headers documents
  x-vercel-forwarded-for and x-vercel-ip-country. If unavailable, the admin
  shows Unknown; location may reflect a VPN/egress, not a person.
  Only IPv4 /24 and global IPv6 /48 prefixes are preserved; IPv6 6to4 (2002::/16) is always rejected because it embeds a full IPv4 address.
- The backend caps attempted writes per process (20/min) and accepted rows across replicas: 20/UTC minute, 100/hour, 500/day via atomic Mongo predicates and replay deduplication, with seven-day TTL. Frontend serializes best-effort observations and never repeats a failed page: rapid genuine navigation can replace the one pending route category, and only that latest eligible page is sent after the outstanding request. The original allowlisted referral stays in tab memory until its first dispatched observation. It survives only a definite local budget/config refusal (the same-origin relay explicitly marks that it never forwarded); the next genuine eligible navigation may carry that category. All other outcomes consume it, including 204 (not proof of storage), unmarked errors, upstream 429, relay timeout, browser abort or lost acknowledgement: the backend might already have stored the first observation. Private routes, storage failures, sign-in and opt-outs discard pending attribution. The first page and its source can still be lost; ambiguous results intentionally under-attribute rather than risk counting the initial referral twice. No unique visitor or exact attribution guarantees. A sleeping Render backend may time out after 2.5 seconds; the 30-second signing window is deliberately not increased, no keepalive or paid upgrade is added. Keep OFF until verified and approved with this known loss. A public
  endpoint inherently can be invoked by bots; no reliability or unique counts
  are claimed. Review Vercel's included function quota and Render throughput.
- No retroactive visits: data starts only when this feature is enabled.

## Offline tests

After installing the existing production-branch lockfile: `npm run test:offline`
and `./node_modules/.bin/tsc --noEmit --incremental false`. Tests check privacy,
masked networks, authenticated suppression, referral allowlisting, gateway
same-origin, payload/authorization, signed relay, and rate caps.

Optional local browser admin test: start Next on `127.0.0.1:38172` with
`NEXT_PUBLIC_API_URL=http://127.0.0.1:38173` and
`NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED=false`. Supply a local Playwright Core
installation via `PLAYWRIGHT_CORE_MODULE` and run
`node tests/visitor-admin-browser.cjs`. It puts a synthetic admin claim in a
fresh browser only, intercepts all API calls, checks desktop/narrow screen
rows, unknown/empty/error states, refresh, and blocks non-loopback traffic.
Backend real RBAC is covered by the independent HTTP tests, not the mock.

Run `node tests/visitor-referral-browser.cjs` with the same local Chromium/
Playwright environment for the isolated referral lifecycle check. It transpiles
the actual observer and React component, uses a synthetic router and intercepted
requests only, and verifies late committed/uncertain relay results, explicit
pre-forward refusal versus unmarked errors, rapid navigation, private/auth/logout
exclusion, blocked storage, opt-out and OFF. No live
request is sent; this fixture does not replace the full locked Next.js build or
the normal storefront/browser suite.
