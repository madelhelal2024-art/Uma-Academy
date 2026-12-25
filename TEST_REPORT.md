# Verification · 17 December 2026 · production preparation
- Playwright suite on commit 32c22fe: 14 of 14 passed in 1.2 minutes.
- Local build without `VERCEL_ENV=production` and hosted preview koqgm4fxe both send `X-Robots-Tag: noindex, nofollow`; production builds send none, so the public site can be indexed there. Not verified on a production deployment yet; none has been made.
- Vercel production variables are set (see docs/academy/launch.md). No production deployment, domain or DNS change was made.

# Verification · 17 December 2026 · full course on the hosted preview
- Hosted preview (commit cb6c875, `noor-academy`), English interface: the administrator built «Live check 14:30» in the course builder with a unit and a lesson, enrolled Demo Learner on publication and published it; Demo Teacher saw the course, scheduled a class for the next day and created a timed-free multiple-choice quiz; Demo Learner at 390 px width saw the class and the quiz without its key, answered and was graded 100 automatically; the administrator's learner profile, loaded through the paged list, showed the quiz with 100/100; the parent saw the new course and the grade, with the quiz questions withheld. No page errors.
- Database: the course, enrollment, lesson, session, quiz, quiz-key and submission are in `academy_records`; the four notices and four audit entries of the run are in `academy_events`.

# Verification · 17 December 2026 · Playwright suite
- `npx playwright test --trace off` with the preinstalled Chromium (`CHROMIUM_PATH`), local mode, production build of commit cb6c875: 14 of 14 passed in 1.4 minutes, including 72 portal menu destinations at desktop and phone widths. First full run of the suite since the Arabic interface, parent accounts, archive and paged administrator lists.

# Verification · 17 December 2026 · email, password links and placement messages
- New `lib/mail.ts` sends through Resend's HTTP API when `RESEND_API_KEY` and `EMAIL_FROM` are set; otherwise it logs recipient and subject only. Messages are Arabic then English, with user text escaped.
- Password links: `passwordToken()` signs the account id, its epoch and an expiry with the session secret. `/forgot` sends a 60-minute link and gives the same answer whether or not the address has an account; rate limited per address and per IP. `/reset` spends the link by advancing the epoch and saving before Supabase Auth changes the password (`academy-server` action `password`), which also ends every open session. New accounts receive a 7-day link to choose their own password. Placement requests email `ADMIN_NOTIFICATION_EMAIL` and send the visitor a confirmation in the site language.
- `npm test`: 20 of 20 passed. New test: escaping, bilingual layout, empty fields left out of alerts, nothing sent without a key.
- Local mode with body logging: admin created Sara and the welcome link set her password; the same link was refused («Link expired or already used»); the old password was refused and the new one worked; forgot-password gave the same answer for unknown and known addresses and emailed only the known one; changing the password ended Sara's open session (redirect to /login); a placement request from /ar/placement emailed the inbox and the visitor.
- Hosted preview ccr2324m7 with `academy-server` version 5: the login page links to /forgot; forgot-password answered as designed and the runtime log showed only `[mail:log]` with recipient and subject, no link; a forged token on /reset was refused with the bilingual message. No page errors.
- Not tested: real delivery through Resend (no account yet) and the hosted password change, which needs an emailed link.

# Verification · 17 December 2026 · administrator lists a page at a time
- One-year simulation after archiving: the administrator view was 15.5 MB and every administrator action returned it. Submissions 29.4%, sessions 18.7%, attendance 17.6%, evaluations 17.0%, assignments 15.5%.
- Administrators now get `compactView()` without submissions, evaluations, assignments and attendance; quizzes carry `answered` so editing stays blocked once responses exist. Those four kinds load through the read-only `list` action: 100 rows per page, newest first, filtered on the server by status, person, course and text (titles, body, learner and course names); CSV export asks for up to 5,000 rows. Sessions stay in the view for the calendar and conflict checks.
- Simulation: compact administrator view 3.14 MB (from 15.5 MB) built in 161 ms; one filtered page 59 KB in 4 ms.
- `npm test`: 19 of 19 passed. New test: compact view drops paged kinds only for administrators and marks answered quizzes; pages of 100 with totals and newest first; filters by status, person, course, body text and course name; export up to 5,000; only administrators and only paged kinds.
- Local mode, Arabic, 250 submissions and 120 attendance rows: Submissions showed 100 / 250, then 200 / 250 after «عرض المزيد»; status Submitted 63; search «إعراب» 1; CSV had 250 rows; grading one submitted answer changed the count to 62 and refreshed the list; Attendance 100 / 120; Demo Learner's profile read 80 / 120 present and 125 submissions. Responses 0 to 97 KB. No page errors.
- Hosted preview 6jr13d2vd: the administrator's Attendance page loaded from `list` (1 / 1), and «Show older history» added the archived row (2). No page errors.

# Verification · 17 December 2026 · archived history and nightly archive (batch 2)
- `historyScope()` decides what a caller may read from the archive: administrators all courses and learners; teachers the courses they teach; learners the courses they were enrolled in and only their own attendance; parents the same for linked children. The new `history` action returns before any write path. `academy_archive_read(courses, learners, older_than, limit)` returns that scope newest first, 200 sessions per page with their attendance.
- Portal: Attendance and Class schedule show «Show older history» until no older page remains. Archived rows are merged at display time, read-only in details, and excluded from attendance counts, teaching hours, profile summaries and attendance choices because the tallies already include them.
- `npm test`: 18 of 18 passed. New test: scopes for learner, parent, learner without enrollments, both teachers and administrator; reads return newest first, only the learner's attendance for learners and parents, all attendance for the teacher, nothing for another teacher; two-row pages continue from the cursor; signed-in users cannot call the RPC.
- Hosted `noor-academy`: migration applied, `academy-server` version 4 accepts `history`. Demo data was added: «Arabic for Kids (demo)» with Demo Learner, sessions 90 and 5 days ago and in 3 days, attendance for the first two. `academy_archive_old(60)` moved the old session and its attendance; tallies read one present of one marked for the learner and 45 minutes, one class, for the teacher.
- Hosted preview 4m8jk3emu, Arabic interface: learner and parent saw Sessions attended 2 before and after loading history; Attendance went from one row to two, the button changed to «لا يوجد سجل أقدم», and the archived row's details showed «سجل مؤرشف · للاطلاع فقط» with no edit or request actions. The teacher's schedule showed the archived, recent and upcoming sessions, and teaching hours read 1.50 completed and 0.75 scheduled. No page errors. One run read the list before the first history response arrived; the script now waits for the response.
- `pg_cron` enabled; job `academy-archive` runs `academy_archive_old(60)` daily at 03:47 UTC (`supabase/cron.sql`).
- Security advisor: no new findings beyond the intended deny-all table `academy_archive`. Leaked-password protection is off in Auth settings.

# Verification · 17 December 2026 · archive of old sessions and attendance (batch 1)
- New table `academy_archive` and RPC `academy_archive_old(horizon_days default 60, minimum 30)`. It moves sessions that ended before the horizon, with their attendance, unless an active class subscription of an enrolled learner started before the session (remaining hours keep counting it). Per-person `tally` rows in the snapshot accumulate archived teaching minutes by status, completed classes, attendance marked and present. The revision advances so open requests reload.
- Server: creating or moving a session earlier than 60 days ago is refused, so conflict checks never miss archived sessions. Learners see their own tally, teachers their own and their learners'. The portal adds tallies to Sessions attended, teaching hours and the profile summaries.
- `npm test`: 17 of 17 passed. New test: two old sessions and their attendance move; recent, future and subscription-covered sessions stay; tallies are 45 completed and 30 scheduled minutes, one completed class, one present of two marked; a second run moves nothing and changes no total; a later run adds to the totals (105 minutes, two classes, two present of three); tally visibility per role; a backdated session is refused; signed-in users cannot read the archive or run the function.
- One-year simulation with notices and audit apart and a 60-day horizon: snapshot 58.6 MB to 15.5 MB (39,000 rows); slowest view 1.3 s to 0.27 s. Submissions, evaluations and assignments still accumulate.
- Hosted `noor-academy`: migration applied. In a rolled-back transaction an old session and its attendance moved, a recent session stayed, and the tallies read 45 minutes and one present; afterwards the archive was empty and no rows remained.
- Not yet: viewing archived history from the portal and the nightly schedule. The function is not scheduled, so nothing is archived until batch 2.

# Verification · 17 December 2026 · notices and audit stored apart
- Measured share in the one-year simulation: sessions 30.8% of bytes, attendance 29.1%, audit 19.4%, submissions 7.8%, evaluations 4.5%, assignments 4.1%, notices 3.6%. Moving audit and notices out reduces each request's snapshot by about 23% (58.6 MB to about 45 MB at 52 weeks). Sessions and attendance remain the bulk.
- New table `academy_events` for `audit` and `notice`. `academy_apply` routes rows of those kinds there; `academy_events_for(recipient, include_audit, limit)` returns a user's latest notices and, for administrators, the latest audit entries (at most 500). Existing rows were moved.
- The server loads these per request after identifying the user (100 notices, or 500 with audit for administrators) and records them in the baseline, so unchanged ones are never sent back.
- `npm test`: 16 of 16 passed. New test: notices and audit go to the events table and not the snapshot; each user gets only their own notices; marking one read is sent as one upsert and updates the event; direct reads show own notices only, administrators all events; the RPC is closed to signed-in users. The change-only save test now compares the snapshot without these kinds.
- `npx tsc --noEmit` and `npm run build` passed. Hosted `noor-academy`: migration applied, the three stored audit rows moved; `academy-server` version 3 accepts `events`.
- Hosted preview il7s2q5mt: admin recorded a payment for Demo Learner from the UI. The payment was stored in `academy_records`, its notice and audit entry in `academy_events`. The student saw the unread badge and the notice, marked it read, and the event's status became Read. The admin audit log listed the entries.

# Verification · 17 December 2026 · saving only changes
- Load simulation, 300 one-to-one learners, 25 teachers, three classes a week with attendance, fortnightly grades, assignments, submissions, notices and audit rows. Full state: 4.8 MB after 4 weeks, 15.1 MB after 13, 29.5 MB after 26, 58.6 MB after 52 (172,502 rows). Every save used to send the whole state, and the Edge Function refuses bodies over 6.5 MB, so saves would have stopped after about six weeks at this size.
- Saves now send only inserted, changed and deleted rows and changed profiles to the new `academy_apply` RPC, under the same revision check. At 52 weeks, adding one class sends 0.8 KB instead of 58.6 MB. A request that changes nothing sends nothing.
- `npm test`: 15 of 15 passed. New test: after applying a delta with new rows, a removed row and a renamed profile, the stored snapshot equals the in-memory state, order included; an edit is sent as one upsert; a stale revision is refused; authenticated users cannot call the RPC.
- `npx tsc --noEmit` and `npm run build` passed. Migration applied to `noor-academy`; `academy-server` version 2 accepts `apply` and still accepts `commit`.
- Hosted preview k6m0rnrnb on `noor-academy`: a visitor's placement request was stored at position 0 ahead of older rows; the admin then set it to Contacted with a note from the UI, and the same row changed in place while the revision advanced from 5 to 6.
- Still open: every request reads the whole snapshot (58.6 MB at 52 weeks), and the slowest view took 1.3 s at that size. Reads are the next step.

# Verification · 17 December 2026 · parent accounts
- `npx tsc --noEmit` and `npm run build` passed. `npm test`: 14 of 14 passed. The new test covers: only an administrator links, only a parent account to a student account, never twice; the parent sees the linked child's course, evaluation, payment and quiz (without questions) and nothing of another learner; no messages, notices or notes; emails blanked; every write refused; removing the link or disabling the child ends access; the database accepts the role and RLS returns no records to a parent.
- First run failed: a parent still saw the link row after the child was disabled. The view now lists links only for active children.
- Local mode, Arabic interface: admin created «أم يوسف» as a parent and linked her to Demo Learner. She saw the child's course, session and grade 92, not the other learner's 55, and no add buttons; a direct POST returned 403. With a second child linked, the duplicate link was refused with «مرتبط بالفعل», and the child picker filtered grades per child.
- Not run: Playwright suite.

# Verification · 17 December 2026 · Arabic dashboards
- `npx tsc --noEmit`, `npm run build` and Prettier on the changed files passed. `npm test`: 13 of 13 passed.
- Local mode (`next start`, synthetic accounts): a script opened every sidebar page of the three roles in Arabic, 30 admin, 17 teacher and 23 student pages, and the add form where one exists. No page errors. English lines fell from 70 on the first pass to content only: page and person names, and the technical terms UTC, HTTPS, CSV and V18.
- In Arabic, admin added a teacher by choosing «معلم»; the stored role was `teacher`. Options keep their English value, so Arabic labels never change stored data.
- In English the shell stays LTR with the original labels and no Arabic text.
- Hosted preview a3f0578: admin, teacher and student dashboards checked in Arabic before the last label fixes.
- Not run: Playwright suite.

# Verification · 17 December 2026 · learner visibility
- `npx tsc --noEmit` passed. `npm run build` passed. Prettier check passed on the changed files.
- `npm test`: 13 of 13 passed. New test: through `view()` and through RLS in PGlite, a learner does not get a lesson in a hidden unit, a quiz on that lesson, a quiz on a draft lesson or a quiz before its start; the learner still gets open lessons and quizzes, and before opening sees the quiz without its questions. The teacher still reads all of them.
- First run failed: inside the policy function a parameter named `data` was shadowed by the column `data`, so the linked-lesson lookup leaked. Parameters renamed; test then passed.
- Hosted `noor-academy`: migration applied. In a rolled-back transaction with the synthetic student and teacher, the student read the open lesson and its quiz but not the hidden lesson, its quiz or the future quiz; the teacher read all five rows. The rollback left only the earlier placement record.
- Not run: Playwright suite.

# Verification · 17 December 2026 · hosting moved to Supabase noor-academy
- Applied the three migrations in order to Supabase project `noor-academy` (eu-central-1). The project also holds an unrelated earlier site's tables; names do not overlap and no academy table existed before.
- Rotated the Ed25519 key pair. Deployed `academy-server` with the new verify key and JWT verification off, as documented. The private key is only in the Vercel Preview variable `ACADEMY_SIGNING_KEY`.
- Created the three synthetic `@academy.test` accounts directly in Auth and `academy_profiles`. Earlier review data on the previous Supabase project was not copied.
- Vercel preview qhsvtk06e (commit fe11ef6, branch alias): admin, teacher and student each signed in and reached `/lms/admin`, `/lms/teacher` and `/lms/student` with no page errors. The admin dashboard read three users from the new database. Anonymous `GET /api/academy` returned 401. A placement request submitted from `/placement` was stored as a `placement` record with status New, and the revision advanced.
- Not run: the Playwright suite, write tests for courses, sessions and quizzes on the hosted preview.

# Verification · 17 December 2026 · courses, curriculum, lessons and exams
- Node 24.22.3. `npx tsc --noEmit` passed. The separate Games Studio workspace is now excluded from the LMS type check, because its own packages are not installed with the LMS.
- Clean `npm run build` passed (Next.js 16.5.1, webpack).
- `npm test`: 12 of 12 passed. The six earlier tests still pass. Six new tests in `tests/assessment.test.mjs` cover all eight question types, partial credit, Arabic marks, keys hidden from learners, legacy imported keys, written answers held for grading, time limits, opening dates, quiz edits locked after the first response, bulk enrollment, teacher reassignment with future sessions and a refused clash, lesson types, live start times and hidden units. Each test also checks that other teachers and students are refused.
- Local HTTP smoke test against `next start` in local mode with throwaway passwords: admin built a course with an article, a live lesson and a hidden unit, enrolled the student in bulk, the teacher created a timed unit test with three question types, the student was refused before pressing start, then started, submitted and saw two lessons and no answer key. The essay held the result at Submitted until the teacher graded it 88. The teacher was refused bulk enrollment and teacher reassignment.
- Not run: the Playwright browser suite. No Chromium is installed in this workspace, and on 17 December the Playwright browser download was refused by this workspace's network settings. The existing browser tests were kept compatible (same labels for the first multiple-choice question and the course builder) but were not executed in this increment.
- Vercel preview 1uto4zps0 (commit 0dd641a, preview target, built from GitHub) returned HTTP 200 for the login page and 401 for anonymous academy API access.
- Not run: hosted login or write tests on the Vercel preview. Preview passwords were not read.

# Verification · 16 December 2026
- TypeScript check passed. Scoped ESLint on Portal, Calendar and domain used the adjacent games workspace config. No full repository lint claim.
- Production build passed before unused symbol cleanup.
- Six local Node tests passed including PGlite authorization and scheduling checks.
- Twelve Playwright regression cases passed with synthetic accounts, including 70 destinations at desktop and phone widths.
- Separate 390px scheduling case passed after refreshing the student and admin views following fixture setup. Verified approval via student API readback. This does not verify automatic live refresh. The thirteen cases have not been run together.
- Vercel preview htwdtf7uo returned HTTP 200 for home and login and 401 for anonymous academy API access. Deployment predates unused symbol cleanup and the extra test.
- No hosted write test of schedule review, physical handset test, full penetration test or full reference parity certification.
