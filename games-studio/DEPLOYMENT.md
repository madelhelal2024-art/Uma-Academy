# Deployment

## Local verification

Use Node 24, Chromium and FFmpeg. From games-studio run

```sh
npm ci --legacy-peer-deps
npm run lint
npm run check
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The tests use disposable in-process fixtures on loopback. Set CHROMIUM_PATH for a separate Chromium executable. Never set GS_TEST on a hosted deployment. The Playwright setup generates its own secret. The current browser tests expect a production build first.

## Hosted review

The app is deployed from this directory to a separate Next.js Vercel project using direct uploads. GitHub pushes alone do not deploy it. Use the protected Preview link supplied separately. The first automatic Vercel deployment received the standalone production alias without the Preview secrets, so that alias is not the review link. The academy website and its production domain remain separate.

For an independent environment

1. Provision a Supabase project, review the migration and apply [001.sql](supabase/001.sql) once. Do not reapply to the shared review database.
2. Generate a fresh Ed25519 key pair offline. Replace the pinned SPKI public key in [gateway.mts](supabase/gateway.mts). Deploy this as games-private with TypeScript entry point index.ts. The function uses its own signed-request verification in place of the standard gateway JWT check. Keep that check intact.
3. Store GS_SIGN as the base64-encoded PKCS8 private key, GS_SESSION as a fresh high-entropy secret, GS_URL as the project endpoint and GS_KEY as the publishable key in Preview-scoped Vercel variables. No service role key belongs in Next.js.
4. For an empty test environment only, run node --env-file=.env.local supabase/seed.mjs with GS_FIXTURES supplied by an untracked secret manager as a JSON array of five independent random passwords. The seed uses the studio.test domain. The current hosted review has a separate active set on games.test. The first synthetic profiles are disabled. Do not provision real students from this script.
5. Deploy using the games-studio directory and npm ci --legacy-peer-deps. Verify that Vercel marks the review deployment Ready with no production target. Test host and learner on separate devices. Use the temporary share URL on every device before using room invitations.
6. Roll back by redeploying a reviewed revision compatible with the schema. Back up first. No destructive rollback scripts are included.

Only Supabase Realtime hosts persistent sockets in the review environment. A separate server host and operational deployment for Colyseus are still required for later simulation-heavy games.
