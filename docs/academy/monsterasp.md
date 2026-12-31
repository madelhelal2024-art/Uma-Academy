# Hosting on MonsterASP.NET

Arabic, step by step: [monsterasp-ar.md](monsterasp-ar.md).

The website and the learning platform run there as one Node.js server behind IIS. Records and sign-in use MonsterASP's own PostgreSQL database; uploaded files are kept in the site's `data/files` folder. No Supabase project is needed.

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
2. Databases → Add database → PostgreSQL 18. On its Overview page, under Local access, choose Show with password and copy the connection string. The site makes its own tables the first time it opens.
3. Scripting → Environment variables: add the settings below, then Restart application.
4. Files → Upload file → the ZIP → Unzip into `/wwwroot`, with "Overwrite existing files" and "Restart application pool" ticked. `web.config` and `server.js` must be directly in `/wwwroot`.
5. Delete the ZIP from the server.
6. Open `/login` and sign in with `ACADEMY_FIRST_ADMIN` and `ACADEMY_FIRST_PASSWORD`. This makes the first administrator, once, and only while no account exists. Change the password, then delete both settings from the panel.

| Setting | Value |
|---|---|
| `ACADEMY_SITE_URL` | The site's address, e.g. `https://example.com`, no slash at the end |
| `DATABASE_URL` | The connection string as the panel shows it (`Server=…;Port=…;…`), or `postgres://USER:PASSWORD@HOST:PORT/DATABASE` |
| `ACADEMY_FIRST_ADMIN` | The first administrator's email (first time only) |
| `ACADEMY_FIRST_PASSWORD` | A strong first password (first time only) |
| `ACADEMY_SESSION_SECRET` | From `node scripts/monsterasp/settings.mjs https://SITE EMAIL`, which prints every setting |
| `INTEGRATIONS_KEY` | From the same command; protects the keys saved on the Integrations page |

Optional: `DATABASE_POOL` (connections, 4 if empty), and `ACADEMY_FILES_DIR` (another folder for the uploads).

Every connection there passes through a pooler (PgBouncer, transaction mode): no session settings, advisory locks or LISTEN in `lib/postgres.ts`.

Never set `ACADEMY_LOCAL` there: it turns on the test accounts.

## Update
Make a new package and repeat step 4. Old files under `.next/static` may stay; delete `/wwwroot/.next` first for a clean copy. **Never delete `/wwwroot/data`: it holds every uploaded file.**

## Backups
Two things hold the academy's data, and a backup needs both, from the same day: the PostgreSQL database and the folder `/wwwroot/data`. Take one before each update and at least once a week, and keep a copy outside MonsterASP. Keep `INTEGRATIONS_KEY` somewhere safe too: without it the keys saved on the Integrations page cannot be read.

## Check after the first upload
- The home page, `/ar`, `/login`, and a sign-in for each role.
- `/studio` leads to the site's own address, not `localhost`.
- Request limits: in `lib/client-ip.ts` the last address in `x-forwarded-for` must be the visitor's. If MonsterASP puts another server in front, all visitors would share one limit.
- An upload of a 4 MB file, and of a video over 10 MB.
- A file's address opened without signing in is refused.

## If it does not open
- 502 again and again: Logs → HttpPlatform debug → Enabled, read the log, then turn it off.
- The host's default page: `web.config` is not in `/wwwroot`.
