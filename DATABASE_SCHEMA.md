# Scheduling storage
The [existing SQL](supabase/migrations/) remains authoritative. No schema change in this increment.

| academy_records ticket field | Meaning |
|---|---|
| mode | Schedule request |
| ref | Session ID |
| author | Requester account |
| period | Session start at submission |
| start, end | Proposed interval |
| body | Reason up to 500 characters |
| status | New → Approved or Declined |

The domain validates the reference and checks for an open ticket by session and requester. Approval rechecks membership, original start, duration and conflicts. A stale proposal can be declined.

# Courses and exams storage · 17 December 2026
No schema change. New fields live in `academy_records.data`.

| Record | New fields |
|---|---|
| course | `unitNotes` (text per unit), `unitHidden` (true or false per unit) |
| lesson | `mode` now one of Text, Article, Video, Audio, PDF, Presentation, File, Link, Interactive, Live; `start` for live lessons; `file` for an uploaded PDF or image |
| quiz | `questions[].type`, `questions[].points`, `questions[].items` (matching), `mode` (exam type), `minutes` (time limit), `pass`, `start` (opens), `end` (due), `reveal`, `shuffle`, `exact` |
| quiz-key | `key` (one entry per question). `correct` is still written when every question is single choice, and imported drafts that only carry `correct` keep grading. |
| attempt (new kind) | `ref` quiz, `course`, `student`, `start`; status Started then Finished |

The existing unique index allows one submission per quiz and learner, so every exam has one attempt.

# Saving changes · 17 December 2026
`academy_apply(payload)` takes `{version, inserts, upserts, deletes, users}`. It checks and advances the revision like `academy_commit`, upserts profiles, deletes and updates the listed rows, and inserts new rows before every stored row in payload order. `academy_commit` stays for the preview setup script.

# Notices and audit · 17 December 2026
`academy_events(id, kind audit|notice, recipient, data, created)` holds them outside the snapshot. RLS: a signed-in user reads their own notices; administrators read all events. `academy_commit` still writes every row it receives to `academy_records`; it is only used to seed an empty review project.

# Archive · 17 December 2026
`academy_archive(id, kind session|attendance, data, archived)` is readable by the service role only. `tally` rows in `academy_records` hold `completedMinutes`, `scheduledMinutes`, `completedClasses`, `present` and `marked` for archived data per person; `ref` is the person.
