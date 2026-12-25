# Studio data model

[Migration](supabase/001.sql) creates the games_studio schema, private gs-media bucket and public.gs_signals. The application uses typed JSON documents held in games_studio.records with UUID identity, tenant, kind and validated body. Tenant and owner indexes support filtering. Active and historical room PINs and profile emails have unique indexes. games_studio.revision provides one write version. Existing academy tables are unchanged.

| Stored kind | Main relationships |
| --- | --- |
| organizations, profiles | Organization name, color, plan and template exclusions. Profile ID matches Supabase Auth. Each profile currently belongs to one organization and one role |
| classrooms, assignments, assignment_submissions | Classroom contains member IDs. Assignments point to a game, class and mode. A submission refers to a scored attempt |
| games, game_versions, question_banks | Each content document contains questions, accepted answers, distractors, durations and media IDs. Versions retain previous content |
| media_assets, favorites | Owner, file metadata and private Storage reference. Favorite state per owner and game |
| game_sessions, attempts | Challenge snapshot, actor, deadlines, per-item feedback, completion result and optional lesson context |
| game_rooms, player_answers | Host, PIN, per-run signal, player list and team membership, round deadline and accepted answers. Ranking is derived from points |
| invoices, payment_transactions, audit_logs | Simulated zero-value billing records and selected staff operations |

Roles, memberships, game templates, team membership, scoreboards, plans and achievements use fields, code registries or computed views. Embed grants are signed and stateless. Separate persistent subscription renewals, notifications and integration grants are pending. The requested full relational table set has not been migrated.

Public clients have no permissions on the private schema. RLS denies all direct client access there. The service-only functions read a snapshot and apply a versioned set of mutations. Public signals expose only a random run ID and monotonic tick. All access to underlying rooms is checked on the application server. This is a review architecture. Add scoped database authorization and normalized foreign keys for production.
