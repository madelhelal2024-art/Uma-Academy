# ALA product boundaries — V0.3

Public website: home, about, programs, pricing, blog, contact. No LMS dashboards in the marketing nav. Login links directly to /lms/; future verified LMS subdomain can replace the route. Separate /store/ and /studio/ surfaces. /lms/student/, /lms/teacher/, /lms/admin/ are clearly labeled previews, not authorization.

Learning: live Zoom and recorded lessons, monthly hour plans, placement/trial, enrollment, course/lesson access, attendance, assignments, reports. V16 draft pricing reference: Starter 5–8h $12/h, Standard 9–13h $11/h, Premium 14–40h $10/h; review before production. Scheduling: store UTC, user timezone display, prevent overlaps and duplicate bookings, auditable reschedules. Exactly three LMS roles; assign on trusted backend, not in UI; administrators provision staff and students; parent linkage where legally appropriate can be handled as separate account relationship, not a fourth dashboard.

Store: one-time PDF purchases with verified entitlement and secure download; interactive books in browser with subscription or one-time license. Active subscription and product entitlement checked server-side for all paid pages/assets; no public storage of paid content. Sample reader and printable PDF are free, original demo assets. No real billing enabled. Keep book plans separate from class-hour plans.

Do not launch real accounts until Supabase project exists, RLS and auth tested, child privacy/consent reviewed, official assets and commercial rights cleared, and domain verified. No changes to current academy domain or legacy LMS in V0.3.