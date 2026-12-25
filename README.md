# UMA Academy

This branch contains the independent **review environment** for UMA Academy. It uses the owner-supplied V18 site, Next.js App Router, TypeScript, CSS, Supabase Auth, PostgreSQL, an Edge Function and private Storage. Keep the existing academy, its domain, original learner records and real transactions separate from this preview.

[دليل تجربة المنصة بالعربي](docs/academy/review-ar.md)

## Review guide

- The English and Arabic sites start at `/` and `/ar`. The internal placement form is at `/placement`. Submit synthetic details and look for them under **Placement requests**.
- Use `/login` for all three account types. The server determines the dashboard from the active profile. This repository contains no working credentials.
- On the administrator dashboard, open **Website Studio → UMA Academy**. Select a section in the preview, choose a language and edit its content. Use **Layers** to reorder by dragging or with the arrow controls. Use **Design** for spacing, typography and background. **Visibility** controls language, device and audience.
- **Save draft** leaves the published copy unchanged. **Publish** changes the preview. **History** opens a copy of a previous revision or the V18 baseline. Publish that copy to apply it. Custom pages can be archived from the SEO tab and republished from the Archived filter.
- **Header & footer → Menu** edits both navigation languages. Use **Pricing** in the page list and select the calculator section to edit hourly rates. **Blog posts** uses the same editor.
- To try the classroom with the synthetic accounts, create a course with its instructor, enroll the learner, then schedule a class. Use the instructor account to record attendance or set an assignment. Submit a written answer as the learner and grade it under **Submissions** as the instructor.
- Admins can restrict selected instructor and learner actions in **Roles & Permissions**. The next server request uses the new settings. Reload other open tabs to update their controls. Course scope and private data access do not expand with these toggles.
- **Class schedule** supports one class or up to twelve weekly dates, list/week/month views and an iCalendar export. A conflict prevents the whole batch from being saved. **Quizzes** supports multiple-choice questions with server-side grading, or a single written response. Use **Students → View profile** for enrollment, participation and result history.
- Book purchases use manual verification. A paid book opens after approval or through a valid eligible library subscription. The preview never takes a card payment. The board works in the teacher's browser and exports PNG.

Read the [reference navigation](docs/academy/site-map.md), [product requirements](docs/academy/PRD.md) and [verification notes and gaps](docs/academy/verification.md).

## Local verification

Use Node.js 24. The browser tests set their own temporary accounts and start a production build at loopback port 3215. If Chromium is installed separately, set `CHROMIUM_PATH` to its executable.

```sh
npm ci
npm run check
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Interactive local mode requires `ACADEMY_LOCAL=1`, a randomly generated `ACADEMY_SESSION_SECRET` longer than 40 characters and distinct `PREVIEW_ADMIN`, `PREVIEW_TEACHER`, `PREVIEW_STUDENT`, `PREVIEW_SECRETARY`, `PREVIEW_HEAD`, `PREVIEW_ACCOUNTANT` values. Leave `SUPABASE_URL` unset when using this mode. Start with `npm run dev -- -H 127.0.0.1`. This opt-in file store only supports isolated development outside Vercel. Ignore and protect local state files.

## Hosted review setup

1. Use a dedicated, empty Supabase project. Apply the SQL files under [supabase/migrations](supabase/migrations) in timestamp order once. The private bucket is called `academy`.
2. For a **new** environment generate a unique Ed25519 key pair offline. Place the base64-encoded SPKI public key in [the Edge Function](supabase/functions/academy-server/index.mts). Deploy as `academy-server` with the file as the TypeScript entrypoint. Built-in gateway JWT validation is disabled on this function because it verifies the server signature over the timestamp and exact request body. Never disable its signature check. The service-role credential stays in Supabase.
3. Configure server-only Preview environment variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ACADEMY_SIGNING_KEY` (base64 PKCS8 private key), and `ACADEMY_SESSION_SECRET`. Do not prefix them with NEXT_PUBLIC. Use restricted deployment access. The preview response headers block indexing.
4. For a new test project only, set the six preview passwords above as separate secret variables. Run `node scripts/prepare-preview.mjs` once in a trusted Vercel preview build with `ACADEMY_PREVIEW_SETUP=1`. Normal builds call only `npm run build`. The setup script rejects profiles outside the dedicated test domain, checks sign-in and RLS and never outputs passwords.
5. Deploy only the reviewed application to a Vercel **Preview**. The existing deployed preview was uploaded directly from the same working files because the Git integration could not retrieve this branch. Future Git pushes alone do not update that preview project.

## Data access and release limits

The API checks the session signature, token validity, active profile and role for every protected operation. A separate [domain module](lib/domain.ts) checks ownership and removes unrelated records from responses. PostgreSQL denies direct end-user writes and applies RLS to direct reads. Server commits use a single revision check inside a transaction. This snapshot design is intended for low-volume review. Replace it with scoped reads and writes before growing the data set. Private uploads are under 4 MB. Do not put real learner data in this deployment.

For implementation details see [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), and [Vercel preview deployments](https://vercel.com/docs/deployments/environments).

## Scheduling preview
Open Class schedule → List → View → Request new time. Submit a future start and reason. Administrators review the ticket in Support. Refresh the schedule after a decision. See [verification](TEST_REPORT.md), [storage](DATABASE_SCHEMA.md) and [access controls](SECURITY.md).
