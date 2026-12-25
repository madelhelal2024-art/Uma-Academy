# 2026-12-25 · Movements
- Learner: the exam result fills a ring and a pass is celebrated; points (10 for a finished lesson, up to 20 for an exam by its best result) worked out from existing records in `lib/points.ts`; "Read with me" in written lessons; "Mistake and correction" in the editor (`ui/LearnerMotion.tsx`).
- Website: reading along and corrections in articles, plan prices that roll, and a tick on a sent request (`public/site-motion.js`).
- Whole words only, never a verse between ﴿ and ﴾, and nothing moves for people who prefer less motion. No schema change.

# 2026-12-25 · Workframe 2027
- Booking page `/book-class` and `/ar/book-class` (program, day, time, time zone), "Class bookings" under Site Builder, a notice to the administrator and a confirmation e-mail. No schema change: new `booking` records.
- Public site: forms work without scripts, 404 page with a 404 status, skip link, one breadcrumb for visitors and search engines (`lib/crumbs.ts`), picture descriptions in both languages (`lib/alts.ts`), book, FAQ and search data in JSON-LD, sitemap with books, courses, dates and languages, styles and scripts cached by content.
- Platform: skip link, named landmarks, page language, no layout shift in Progress and Class schedule, an error page in both languages.
- Logs without personal details: `[vitals]` real visits' speed, `[client-error]` scripts that failed in a browser, `[server-error]` unexpected server errors, `[csp]` policy reports.
- Checks on every push: audit, lint (oxlint), types, unit tests, build, browser tests and Lighthouse.
- Builds and tests now run from any folder on Windows; the Tanzil text keeps its bytes (`.gitattributes`).

# 2026-12-17 · Preview
- Brought the admin course builder from `feature/admin-course-builder` into this branch instead of building a second one.
- Exams: single choice, multiple answers, true or false, short answer, fill in the blanks, matching, ordering and written answers, with points, exam type, pass mark, time limit, opening date, answer reveal, shuffling and an option to require exact diacritics. Graded on the server. Written answers wait for the teacher. Questions can be edited until the first response.
- Lessons: text, article, video, audio, PDF, presentation, downloadable file, external link, interactive link and live lesson with a start time; file upload per lesson; unit descriptions and hidden units.
- People: bulk enrollment and withdrawal in the builder roster, enrollment or instructor assignment from a profile, an optional course when an admin adds a student or teacher, and teacher reassignment that moves future classes and refuses clashes.
- Arabic and English switch for portal navigation and the new screens, right to left in Arabic.
- No schema change. New `attempt` records hold the start of a timed quiz.

# 2026-12-16 · Preview
- Added daily calendar navigation, 15-minute ICS alerts and session format labels. Labels do not enforce capacity.
- Added schedule proposals, administrator decisions, notifications and teaching-hour summaries.
- Added domain and mobile workflow coverage. No schema changes.
