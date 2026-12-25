# API and integrations

## Browser contract

POST /api/game accepts JSON with an op field and requires X-Studio set to 1. Browser requests must be same-origin. Authentication uses the session cookie. The server creates a pseudonymous guest session on the first home request. The endpoint is an action API. A versioned REST resource interface for external clients remains pending.

| Operation | Request fields | Response |
| --- | --- | --- |
| home, logout | No extra fields | Authorized dashboard or logout acknowledgement |
| login | email, password | role |
| save | content, optional id and version | game ID. A stale version returns 409 |
| get, copy | id, optional version | authorized content or independent private draft |
| bank, favorite | content for bank, id for favorite | saved state |
| class, assign | name and members for a class. id, classroom and mode for a task | saved state |
| solo, resume, answer | game id and mode with optional task, then session id, then session id with index and value | challenge and server-scored progress |
| host, join, sync | id and live mode with optional classroom, or pin and name, then room id | projected room view |
| control | id, action, round, optional player ID | host command result |
| respond | id, run, round, value | recorded state. Unknown, duplicate and late answers fail |
| embed, verify | public game id and optional lesson, then signed token | 24-hour grant or its decoded scope |
| sandbox | plan and cycle | simulated invoice ID, no provider transaction |

Upload via multipart form field media to the same route. Retrieve with GET /api/media?id=UUID using the same session. Maximum size per item is 2,500,000 bytes. Supported types are listed in the SQL migration.

## Content

Use [Content and Question](lib/schema.ts). For CSV and XLSX, the first row contains prompt,answer,wrong,group,hint,feedback. Separate wrong choices with a vertical bar. JSON export retains author settings. Imported sets start private. Upload media to the owning account.

## Integration boundaries

Share a public game using /?game=UUID. The editor generates iframe HTML with /?embed=TOKEN. It grants access to public play only. The lesson label flows into the completion context. Never include child identifiers in lesson labels. The current preview requires Vercel access on each device. Third-party cookie restrictions and allowed frame ancestors affect cross-origin launch.

Results can be exported as JSON learning statements. The optional HTTPS webhook sends one pseudonymous event per completed attempt for GS_HOOK_ORG. Configure a trusted GS_ORIGIN, GS_HOOK_URL and GS_HOOK_SECRET of at least 32 characters. The receiver must verify the hexadecimal HMAC-SHA256 over the X-Games-Time millisecond timestamp, a dot and the raw JSON body. Check recency and deduplicate Idempotency-Key. Redirects fail. The 2.5 second callback has no persistent retry queue. No partner destination is configured.

External LMS gradebook delivery, certified xAPI conformance, LTI 1.3 launches, cross-platform SSO and book-provider acceptance remain pending. Never pass LMS passwords to this endpoint.
