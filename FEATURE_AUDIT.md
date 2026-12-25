# LMS baseline · 16 December 2026
Scope is the academy-studio application preserved in the games-studio branch. See [original inventory](docs/academy/inventory.md) and [verification](docs/academy/verification.md).
- Existing — Next.js bilingual V18, four programs, placement intake, visual builder, SEO, version history, Supabase Auth, signed gateway, RLS, profiles, permissions, courses, enrollment, weekly batches, attendance, assignments, scoring, reports, certificates, messages, tickets, private PDFs and manual payments.
- Needs Improvement — teacher rescheduling directly changes sessions, weekly calendar lacks a daily filter, external meeting links, local board, restricted mobile editor, manual commerce and English dashboard labels.
- Missing — parent portal, payroll, recurring billing, working windows, leave, native video and shared board, LMS game score ingestion and student schedule requests.
- Broken — no confirmed baseline failure from prior test suite. No claim of complete interaction coverage.
- Planned — request review, calendar reminders, hours and daily view in this increment.

# Courses and exams · 17 December 2026
- Existing, reused — course builder from `feature/admin-course-builder`, Add user, enrollment, quiz keys, grading, file uploads and permissions.
- Added — eight question types with settings, ten lesson types, unit notes and hidden units, roster management, teacher reassignment, Arabic switch.
- Not yet — question bank, multiple attempts, proctoring, certificates tied to pass marks, translation of every older portal label.

# Arabic dashboards · 17 December 2026
- Added — Arabic labels for every portal page, form, status, permission and server message, Arabic dates, and Arabic menu search.
- Not translated by design — user content, course, page and person names.

# Parent accounts · 17 December 2026
- Added — parent account type, administrator-made guardian links, read-only view of linked children's courses, schedule, attendance, assignments, results, certificates and billing, a child picker, and Parents and Guardian links pages for administrators.
- Not yet — messages between parents and teachers, parent self-registration, consent records.
