# Hosting on MonsterASP.NET

The website and the learning platform run there as one Node.js server behind IIS. Sign-in, records and files stay in the academy's own Supabase project (never `noor-academy`).

## Plan
- **Free**: a trial only. No own domain, 256 MB of memory, stops after 30 idle minutes.
- **Premium**: needed for the real site (own domain with HTTPS, 512 MB). Ask support to turn on AlwaysRunning.

## Make the package
On Windows, in the project folder:

```
npm ci
node scripts/monsterasp/package.mjs          # trial: closed to search engines
node scripts/monsterasp/package.mjs --live   # the real site
```

It writes `dist/uma-monsterasp.zip`. It holds no passwords or keys.

## First time
1. Control panel → Websites → create the site.
2. Scripting → Environment variables: add the settings below, then Restart application.
3. Files → Upload file → the ZIP → Unzip into `/wwwroot`, with "Overwrite existing files" and "Restart application pool" ticked. `web.config` and `server.js` must be directly in `/wwwroot`.
4. Delete the ZIP from the server.

| Setting | Value |
|---|---|
| `ACADEMY_SITE_URL` | The site's address, e.g. `https://example.com`, no slash at the end |
| `SUPABASE_URL` | From the academy's Supabase project |
| `SUPABASE_PUBLISHABLE_KEY` | From the same project |
| `ACADEMY_SIGNING_KEY` | Private key from `node scripts/new-keys.mjs`; its public half goes in `supabase/functions/academy-server` |
| `ACADEMY_SESSION_SECRET` | From `node scripts/new-keys.mjs` or any random text over 40 characters |
| `INTEGRATIONS_KEY` | From `node scripts/new-keys.mjs`; protects the keys saved on the Integrations page |

Never set `ACADEMY_LOCAL` there: it turns on the test accounts.

## Update
Make a new package and repeat step 3. Old files under `.next/static` may stay; delete `/wwwroot/.next` first for a clean copy.

## Check after the first upload
- The home page, `/ar`, `/login`, and a sign-in for each role.
- `/studio` leads to the site's own address, not `localhost`.
- Request limits: in `lib/client-ip.ts` the last address in `x-forwarded-for` must be the visitor's. If MonsterASP puts another server in front, all visitors would share one limit.
- An upload of a 4 MB file.

## If it does not open
- 502 again and again: Logs → HttpPlatform debug → Enabled, read the log, then turn it off.
- The host's default page: `web.config` is not in `/wwwroot`.
