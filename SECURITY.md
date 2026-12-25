# Access controls
Preserve roster filtering, RPC restrictions and RLS in the existing migrations. Use isolated preview accounts and server-only credentials. Never put real learners in fixtures. A caller must be active on the course to request a move. Only administrators can review. Generic status updates cannot decide schedule tickets.

Before rollout test concurrent approvals, expired sessions, revoked roster access and forged references in an isolated hosted database. Check teacher direct rescheduling permissions against academy policy. No new paid services or production migrations.

# Courses and exams · 17 December 2026
- Grading, time limits, opening dates and due dates run on the server. Keys stay in `quiz-key` records, which learners never receive from the API and RLS does not expose to them.
- Only admins build courses, enroll students in bulk, reassign teachers and link a new account to a course. The course is checked before the account is created, so a refused link does not leave an unused sign-in.
- Closed 17 December 2026: migration `20261217120000_learner_visibility` adds a restrictive RLS policy, so a learner cannot read a lesson in a hidden unit, anything linked to such a lesson or to a draft lesson, or a quiz before it opens. The server view also withholds a quiz's questions from learners until it opens; before this change the questions reached the learner's browser early.
- `attempt` records fall outside the RLS read policy for non-admins, which is the safe default.

# Parent accounts · 17 December 2026
- Only administrators link a parent to a student; links are records, not client claims. The server builds the parent's view from each linked child's own view, so a parent never sees more than the child, and drops messages, notices, notes, goals, tickets, files, attempts, quiz keys and quiz questions.
- `operate()` refuses every action from a parent. RLS keeps the default deny for the role: a parent reads only their own profile directly.

# Archive · 17 December 2026
- `academy_archive` has RLS enabled with no policy: signed-in users cannot read it. Only the academy server reads it, through `academy_archive_read`, after `historyScope()` limits courses and learners. Archived rows are returned read-only and every write still goes through `operate()`, which cannot find them.
- Before launch, enable leaked-password protection in Supabase Auth.

# Email and password links · 17 December 2026
- Password links are HMAC-signed with `ACADEMY_SESSION_SECRET`, expire (60 minutes, or 7 days for new accounts) and work once because they carry the account epoch. Forgot-password answers the same for every address. Links are never logged on Vercel; `ACADEMY_MAIL_LOG_BODY=1` prints bodies only outside Vercel for local testing.
- Set `ACADEMY_SITE_URL` in production so links always use the public address.

# Workframe 2027 review · 25 December 2026
- Kept on purpose: the session cookie is `SameSite=Lax`, not `Strict`, so links in e-mails open signed in; every change also needs the same origin and the `X-Academy` header. A form sent without scripts is accepted for public requests only, from the same origin. `X-Frame-Options` is `SAMEORIGIN` because the site builder previews pages in a frame.
- Imported PDFs (`/api/files/remote`) follow a redirect only while it stays on the original site.
- Server and browser errors are logged without messages' e-mail addresses or long numbers; visitors never see details.
- Open, for the owner: enforce the strict policy in production (`CSP_ENFORCE=1`) after a week without `[csp]` lines; two-step sign-in for administrators; `includeSubDomains; preload` on HSTS once every subdomain is on HTTPS.
