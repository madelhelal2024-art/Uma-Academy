# Delivery gates

## P0: foundation
- Review current EduPilot/ALA LMS integration before rewriting.
- Approve brand assets and bilingual UX. Verify accessibility and mobile layouts.
- Provision separate database only after organization and cost approval.
- Server-side identity, invitations, roles, parent/student linking, audit logs, isolated storage and automated authorization tests.
- Catalog, programs, scheduling, placement workflow, CMS draft/review/publish.

## P1: connected learning
- Enrollments, sessions, attendance, assignments, quizzes and progress; no real learner data until privacy and security gates pass.
- Arabic-first whiteboard: teacher-managed rooms, permission checks, versioned snapshots, immutable verified Quran text with separately stored annotations.
- Licensed PDF catalog, verified server-side entitlements and payments; adult-managed accounts where required.

## P2: growth
- Interactive reader, teacher resources, search indexing after editorial review, optional public editorial ads only subject to applicable age/consent policy. No advertising in student areas. Pilot then measure trial conversion, attendance, retention, board adoption and correctness.

## Acceptance
Each feature requires implementation, automated tests for success and denial cases, mobile and RTL QA, accessibility, privacy review, deployment verification and a rollback plan. Preview does not satisfy production acceptance.