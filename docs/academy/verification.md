# Preview validation · 15 December 2026

## Scope

The reference study used authorized demo accounts and read-only navigation. [Inventory](inventory.md) and [site map](site-map.md) describe observations. [The PRD](PRD.md) describes targets. Some menus are broader than the implementation. No live domain was redirected and no original student or instructor record was imported.

## Checks on the hosted review project

The earlier protected build and the [current application revision](https://github.com/madelhelal2024-art/Arabic-Light-Academy/commit/23ccc05157beeaaeb373ac93cf9e5457f98f91fa) share the review database. The initial sign-in, placement, incorrect-role and publishing checks were performed on the earlier build. On the current build we repeated all three sign-ins, checked the public pages and exercised the following teaching flow.

1. The administrator created a clearly labelled demonstration course, assigned its instructor, added an active enrollment and scheduled two weekly classes at 17:00 in Africa/Cairo on 19 and 26 December 2026.
2. The instructor saw both dates, published two Arabic multiple-choice items in one quiz and set a written assignment.
3. The student saw the dates, submitted the written assignment and opened the quiz with two unanswered questions. The test account still has its only quiz attempt. Automatic scoring was checked in the isolated suite.
4. The instructor saw the written submission awaiting review. Supabase counts confirmed one class series with two dates, one enrollment, one course, one quiz, one private key record for grading, one assignment and one written submission. All are synthetic review fixtures. Test sessions were signed out.

### Other checks

- The Vercel Preview build reached READY. An access link opened the English home page in Cloud Browser. The Arabic version displayed all four programs and a login link. The XML sitemap returned 40 links after test cleanup.
- A synthetic placement request selected Qur’anic Arabic, Egypt, Africa/Cairo and Evening. The site confirmed receipt and the administrator saw the matching details. The request was marked Closed with a test note.
- The same sign-in form routed the three separate test accounts to their correct dashboards. With the student signed in, visiting the admin route redirected to the student panel. The instructor opened the lesson board (then called Teaching Studio). Test sessions were signed out.
- The administrator created a separate verification page, saved a draft, published it to the protected preview and opened it in another tab. Arabic text persisted. The page was archived, returned HTTP 404 and left no public test page. The database retained the closed request, archived test page, versions and audit entries.
- An unauthenticated API request returned HTTP 401. The admin route returned login content for a visitor. Supabase Auth was also checked in a controlled preview build for each role, including own-profile access, denied direct snapshot RPC and denied anonymous records.
- The database has the academy, limit_rpc and roster_scope migrations. The security advisor still flags disabled leaked-password detection. No real data should be entered.

## Repeatable local checks

Node type checking and the production build completed. [Five Node tests](../../tests/database.test.mjs) cover ownership, validation, cross-course restrictions, withdrawal, RLS and stale revision handling. PostgreSQL checks run in PGlite with simulated Supabase roles. They include an instructor withdrawal check for direct access to an enrollment and evaluation, a check that an enrolled learner cannot select the quiz key, immediate write restrictions and a conflict late in a weekly batch.

[Twelve Chromium scenarios](../../tests/academy.spec.ts) ran against the production build with an isolated local store.

| Area | Assertions |
| --- | --- |
| V18 | Four program cards, pricing recalculation, mobile menu, Arabic text direction, program selection and form submission |
| Builder | Canvas, adding sections, moving, undo, redo, draft isolation, publication and V18 restoration |
| Access | Sign-ins, denied writes, scheduling conflicts, attendance, hand grading, book access before and after manual approval, account disablement and studio controls |
| Mobile site | Both languages, sitemap, internal destinations, image decoding and page widths at 390 px |
| Blog | Mobile post, Arabic content, description entry, conflict rejection, unsafe menu rejection, publication, structured article metadata, category selection and search |
| Administration | Request assessment, course detail edit, teacher edit denial and logout |
| Structure | Bilingual menu, upload access before and after publication, drag and drop, archive and republication |
| Calendar and permissions | Disable scheduling during an instructor session, reject a direct attempt, restore access, create three weekly lessons, navigate mobile month and week views, download and check the iCalendar file |
| Learner record and assessment | Instructor creates an Arabic multiple-choice question, student receives no answer key, invalid and repeated attempts fail, valid answer scores on the server, and the admin sees the grade and updates the display name |
| Portal navigation | Open 69 menu destinations across all three accounts. Confirm each heading, check for runtime errors and measure the page width at desktop size and after changing to a 390 px viewport |
| Subscriptions and billing | Grant a library link with an active subscription, withdraw it on cancellation and deny it after expiration. Reject student confirmation of a payment, record an administrator confirmation and refund, check notices, message read state and a certificate |
| Accounts and contact | Create a local test learner, reject a duplicate, sign in, deny a privileged action, deactivate the account, reject both the open session and another sign-in, and verify an Arabic contact submission appears in the admin inbox |

These checks do not certify every interaction on every device. Browser tests used Chromium with viewport emulation, including resizing already-open views. The PDF fixture verifies access rules only. Local tests do not prove a live payment, delivery by email or a working third-party book provider.

## Remaining work before a production decision

- Compare the remaining record-level dialogs and permission variants using safe demo fixtures. The original back office has additional authoring, advanced reporting, moderation, automation, communication and configuration screens. The portal uses three predefined roles, configurable write permissions and English navigation. List and detail views cover a subset of legacy actions.
- Scheduling covers individual sessions and weekly batches of up to twelve. Changes to a saved date affect that date alone. Meeting links require an external provider. Written answers use manual grading. Multiple-choice items are auto-graded. The whiteboard is local to the teacher's browser. Real-time multi-user editing, proctoring, question imports, affiliate tools and AI features are outside this build.
- The bookstore uses private PDFs or supplied interactive links. Payment tracking and purchase approval are manual. Merchant settlement, auto-renewal, tax handling, refund processing and external notification providers require separate configuration and verification.
- Builder video uses a media URL. Review all public copy, prices, program details, privacy terms and media rights before going live. SEO controls exist, indexing is blocked for review, and advertising eligibility has not been evaluated.
- Replace full dataset snapshots with scoped database operations for scale, verify recovery and key rotation, add durable shared abuse controls and exercise concurrency, storage lifecycle, accessibility, mobile Safari and service failure modes. Password leak detection remains an open Supabase advisory. Re-test signed sessions and access control before onboarding real users.
- The review database is shared across the protected review deployments. Use only the latest preview. Restrict or retire older deployments and rotate test credentials before any wider access. Use version history for editorial recovery. For a code rollback redeploy an approved commit to Preview and verify migration compatibility without dropping data.
