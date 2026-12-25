# LMS implementation scope — PRD v1.0

This scope supersedes earlier LMS prototype assumptions. The owner-provided LMS PRD is the authoritative reference; its PDF is not uploaded to this public repository. This engineering checklist is not a replacement for it.

## Boundaries
- English-only LMS; public marketing site, bookstore and studio remain separate. Login routes to the LMS. Exactly three roles: Student, Instructor, Admin. Moderator is a visual reference for Instructor only, not permission scope.
- Independent implementation, owner-controlled infrastructure, no runtime dependency on EduPilot, no copied source or private data.
- Current static pages are previews only and do not pass production acceptance.

## P0 traceability
| IDs | Work |
| --- | --- |
| ST-01–04 | Student dashboard, enrolled courses/library, local-time live sessions, attendance, submissions, feedback and progress |
| IN-01–04 | Instructor dashboard/work queues, assigned learners, draft/published lessons and materials, group scheduling, attendance, review and resubmission |
| AD-01–04 | Filtered dashboard, invitations/role assignment/disable/audit, content and enrollments, individual/group sessions, filtered reports and audited exports |
| Cross-cutting | Internal read/unread notifications, secure role-based routing, private assets, audit, timezone and conflict checks, unique active enrollment, archived history |

P1 separately approved: quizzes, certificates, paths, challenges, badges, notes/bookmarks, messaging, external calendars, meeting provider integration, store/payments/subscriptions. No live payments or AI in P0. External meeting links may be attached in P0; no in-platform streaming/recording.

## M0 — reference register (pending)
Record screen ID, role, reference URL/path, viewport, data state, user actions, authorized screenshot reference, implementation path, exceptions and owner acceptance. Student/Admin initial screens and Moderator layout are reference candidates only. Do not claim pixel matching before approval. Desktop baseline 1363×936, sidebar ~280px, top bar ~80px; compare at 768 and 390 widths; proposed desktop tolerance 4 CSS px for agreed key elements. Document loading/empty/populated/success/error/denied/menu/tab states. Keep reference screenshots outside public Git unless explicitly cleared.

## M1–M4
M1: test environment, data model, authentication, permission checks and three role routes. M2: end-to-end educational workflow. M3: approved visual comparisons and QA. M4: owner-controlled handover, recovery test, approved production release.

## QA gates
QA-01 end-to-end course/group/enroll/lesson/session/assignment/review; QA-02 role isolation and disabled account revocation; QA-03 local time/conflicts/reschedule/cancel/idempotency; QA-04 drafts, enrollment withdrawal, private expiring file URLs and archive history; QA-05 submission validation, attempts, grading and filtered export consistency; QA-06 approved screen comparison; QA-07 reproducible deployment and recovery.

Data model candidates: User, Role, Course, Group, InstructorAssignment, Enrollment, Module, Lesson, Session, Attendance, Assignment, Submission, Feedback, Progress, MediaAsset, Notification, AuditEvent. RLS and trusted server authorization are required; no real student records in preview. No paid service provisioning, domain change or production release without approval.

Status: scope registered only. M0 approval, database provisioning, implementation, visual comparisons and QA remain pending.