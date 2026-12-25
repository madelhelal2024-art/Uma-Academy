# Validation · 16 December 2026

| Check | Result |
| --- | --- |
| TypeScript, ESLint, Next.js production build | Passed |
| Node domain and integration tests | 33 passed, 0 failed |
| Chromium workflows | 29 passed, 0 failed |
| Hosted database permissions | Anonymous snapshot RPC denied, authenticated commit and direct record read denied, gs-media private |
| Hosted application | Protected Vercel deployment reached READY. English and Arabic library shown. Auth, classroom task, team room and results exercised |

## Reproducible evidence

See [test setup](DEPLOYMENT.md), [engine tests](tests/engine.test.mjs), [browser tests](tests/ui.spec.ts) and [mode matrix](GAME_TEMPLATE_REGISTRY.md). Browser tests ran on a production build with isolated test state, including a teacher plus two separate participant contexts, reload, pause, results and re-entry. The mobile check used Chromium at 390 × 844. A live Phaser screenshot showed connected Arabic letters inside the canvas. Media UI tests used a logo and generated test tones, not recorded speech. The simulated webhook handler checked the signature, tenant selection and omitted display name. No real external webhook or payment was triggered.

## Hosted walkthrough

Four new synthetic accounts signed in successfully in Cloud Browser. The teacher assigned البيت والمدرسة to Arabic A1 and the student saw three attempts. The host created a room with a six-digit code and a QR image. The learner joined with a pseudonym. After the socket lifecycle fix the live indicator appeared. The host started and paused a round. After resume the learner submitted بَاب for Door. The server awarded 100 points, the host saw the same result, ended the run early and restarted into a fresh lobby. A subsequent authenticated teacher report retained 100 of 500 possible points. The assignment attempts remain untouched. The administrator saw the audit entries and the super administrator saw both organizations.

## Corrections and residual risks

Early runs found a mismatch between the local worker and server test passwords, premature input before tiles appeared, and a moving button that never met Playwright's stationary-click check. Matching the worker secret, waiting for tiles, and clicking the moving target center resolved those tests. Layout review corrected a mobile overlap and card illustrations. The room listener originally resubscribed when the connection indicator changed. The updated hosted build kept its live subscription during the observed round. Reports may briefly show earlier totals until refreshed.

The suite checks representative interactions and does not certify all combinations. iOS Safari, real audio quality, workbook round trips, production load, adversarial security assessment, child consent processes, external grade delivery, merchant checkout and sustained WebSocket load remain open.
