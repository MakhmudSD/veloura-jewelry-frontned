# Supported Next.js upgrade candidate

Exact base: `a990f7cf540a2af9399b3b30194f461b9c32e0a8` (scoped live hotfix, not develop).

- Target stable Next.js 16.5.3, preserving the Pages Router and React 18.2.0. Its published package peer dependency supports React 18.2 and React 19. React 19 is a separate migration: the old React Three renderer / react-reconciler 0.27 and legacy editor/picker packages are not automatically compatible with it.
- Security release: https://nextjs.org/blog/december-2026-security-release ; support policy: https://nextjs.org/support-policy ; migration reference: https://nextjs.org/docs/pages/guides/upgrading/version-16 . 15.5.31 is patched but its maintenance window ends Jan 31, 2027, hence target 16 rather than a temporary 15 release. CI uses Node 22, and TypeScript 5.4 satisfies the minimum.
- Preserve Webpack for both dev/build instead of introducing an unrelated bundler migration. Explicit ESLint command replaces removed `next lint`; no old ESLint config was committed. Existing lint debt is not waived by a green build.
- Add the Apollo preflight header to support GraphQL multipart CSRF checking on the coordinated backend follow-up. The backend should permit this header and only activate the check after the compatible client deploys.
- Offline security tests and browser mock use no credentials, no real API and do not place orders. No real payments, provider calls, production DB access or new paid services.

The one-off hosted generation produced the exact Yarn lock (CI run 51007832217). Comparing lock descriptors showed 0 version changes among 1,113 descriptors retained by both graphs; 219 additions and 101 removals come from the Next/ESLint/browser test graph. Next 16 requires `moduleResolution: bundler` and `jsx: react-jsx`; Swiper 8's root package export has no types condition, so add a declaration limited to the actual four symbols used, referencing its real public `swiper/types` declarations. No runtime or CSS changes to Swiper. React 18 support is documented as deprecated in Next 16 and must migrate before Next 17.
