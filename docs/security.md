# Security and privacy gates

- No credentials in Git; the repository is public. Use environment secrets and only publishable client configuration.
- Default deny; server-side authorization for each record and RLS on exposed tables. Roles cannot be chosen by clients. Teachers access only assigned students and sessions. Parents access only verified linked children.
- Do not collect real child/student data in the preview. Review age-appropriate consent, retention, deletion, recording and applicable legal obligations with responsible adults and qualified reviewers before launch.
- Private storage, short-lived signed links, no public student uploads, room admission and rate limits. Test denial cases with distinct users.
- Verify Quran source, text integrity, attribution, media and commercial rights; never edit canonical text through board tools.
- No ad scripts or payment processing in the preview.
- References: https://supabase.com/docs/guides/database/postgres/row-level-security ; https://tanzil.net/docs/Text_License ; https://api-docs.quran.com/legal/developer-terms/ .