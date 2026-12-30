# Launch checklist · portal.uma-academy.example

> **Not valid for UMA yet.** This checklist was copied from another academy's platform. The Supabase project `noor-academy` and the variables below belong to that academy: never connect UMA to them. UMA needs its own Supabase project, its own signing key (`scripts/new-keys.mjs`), its own Vercel project and its real domain first.

Production uses the Supabase project `noor-academy` (eu-central-1) and the Vercel project `uma-academy-studio-preview`. The existing site on uma-academy.example stays as it is; the portal starts on the `portal` subdomain.

## Ready
- Production variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ACADEMY_SIGNING_KEY` (shared with preview), `ACADEMY_SESSION_SECRET` (production only), `ACADEMY_SITE_URL=https://portal.uma-academy.example`, `ADMIN_NOTIFICATION_EMAIL`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.
- Search engines: only production is indexable; preview and local builds send `X-Robots-Tag: noindex, nofollow`. The «Preview · test data only» label shows outside production only.
- Nightly archive at 03:47 UTC (`supabase/cron.sql`, already scheduled).

## Owner actions
1. Resend: verify `notify.uma-academy.example` by adding its DNS records at machineasp.net; then add `RESEND_API_KEY` to Vercel as a sensitive variable for Preview and Production.
2. Decide backups: Supabase Pro (daily backups) or a scheduled export.
3. Review prices (Standard 13 h at $11 costs more than Premium 14 h at $10), policies and terms, and guardian consent wording.
4. In machineasp.net add `CNAME portal -> cname.vercel-dns.com` only after step «Clean preview data» below.
5. AI assistant (course architect, course from a PDF, question generator, blog writer, SEO): add at least one key to Vercel as a sensitive variable for Preview and Production: `ANTHROPIC_API_KEY` (Claude), `GEMINI_API_KEY` (Google Gemini, from Google AI Studio; has a free tier with lower limits, and on the free tier Google may use the content to improve its products) or `OPENAI_API_KEY` (OpenAI). With several keys, `AI_PROVIDER` (`claude`, `gemini` or `openai`) picks the first to try and the others are used when it is down or over its limits. `GEMINI_MODEL` and `OPENAI_MODEL` choose those models (defaults `gemini-2.5-flash` and `gpt-5-mini`). Without any key, previews show sample proposals and production says the assistant is not set up. Usage is limited to 6 requests a minute and 40 an hour per administrator. A PDF sent to the assistant may be up to 4 MB; larger books are cut to the chosen pages in the browser.
6. AdSense, after enough original articles are published on production: apply in AdSense, then add `ADSENSE_CLIENT` (the `ca-pub-…` ID) to Vercel Production. Production pages then carry the `google-adsense-account` verification tag and `/ads.txt` is served. Ad code itself is not added yet: it needs the Content-Security-Policy in `vercel.json` opened to Google's ad domains and the consent message set up in AdSense (Privacy & messaging); do both together after approval.
7. XPay (store payments, docs.xpay.app): in the XPay dashboard create a secret key (`sk_test_…` first, `sk_live_…` after approval) and a webhook endpoint `https://portal.uma-academy.example/api/store/xpay` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`. Add `XPAY_SECRET_KEY` and `XPAY_WEBHOOK_SECRET` (`whsec_…`) to Vercel as sensitive variables. Until both are set, store orders wait for an administrator to approve them under Orders. Test with card 5123 4500 0000 0008, expiry 01/39, CVV 100.
8. Google Search Console and Bing Webmaster Tools: add the site, put both verification codes in Site settings and submit `/sitemap.xml`. Google Analytics: add its ID on the Integrations page.
9. Uptime: create a free monitor (UptimeRobot or Better Stack) on `https://portal.uma-academy.example/login` and the home page.

## In order on launch day
1. Send one test email from the preview (forgot password) and confirm delivery.
2. Clean preview data: remove the synthetic `@academy.test` accounts, the demo courses «Arabic for Kids (demo)» and «Live check …», test placement requests and their archive rows and tallies. Keep the question banks imported from the old site and their audio files (kind `file`, `audio/mpeg`); they were imported with the preview administrator but are real content. Keep also the store books of «عربية القرآن – سورة الناس» (four books and their package) with their PDF, cover and preview files: real content added from Canva with the preview administrator.
3. Create the owner's administrator account; the welcome email sets the password.
4. Production deployment of the reviewed commit, then attach `portal.uma-academy.example` to the project and check HTTPS.
5. Smoke test on the domain: public pages in English and Arabic, placement request and both emails, sign in, forgot password.
6. Decide the preview: it shares the production database. Either remove its database variables or keep it for administrators only behind Vercel login.

## Rollback
Promote the previous production deployment in Vercel. Database changes in this release are additive; no table was dropped.
