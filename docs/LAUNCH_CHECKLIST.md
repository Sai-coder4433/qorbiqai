# QORBIQ AI — PRODUCTION LAUNCH CHECKLIST (PART C §7)

Every launch gate item has a designated **Owner** and verified **Status / Result**. Production rollout to general availability (Gate 4) is permitted ONLY when Gates 1–3 are `PASS`.

---

## Gate 1: Code Complete & CI Verification
| Item | Owner | Command / Evidence | Status |
| :--- | :--- | :--- | :--- |
| TypeScript Strict (`tsc --noEmit`) | Engineering | `npx tsc --noEmit` (0 errors) | PASS (Local) |
| Production Vite Bundle + Worker Esbuild | Engineering | `npm run build` + `esbuild` on `functions/api` & `functions/r` | PASS (Local) |
| Phase 1 Security & Rules Lock Check | Engineering | `npm run test:phase1` (17/17) | PASS (Local) |
| Phase 2 Modular Monolith, RBAC & Fault Isolation | Engineering | `npm run test:phase2` (11/11) | PASS (Local) |
| Phase 3 AI Uniqueness Gate + CI Reservation Guard | Engineering | `npm run test:phase3` (23/23 incl. CI guard, metrics & topic-box-only honesty) | PASS (Local) |
| Phase C2 Multilingual Keywords & Stuffing Detector | Engineering | `npx tsx tests/phase-c2-keywords.test.ts` (5/5) | PASS (Local) |
| Phase C3 Manual Onboarding, MFA & Credit Notes | Engineering | `npx tsx tests/phase-c3-manual-admin.test.ts` (6/6) | PASS (Local) |
| Phase 4 Panels, Scope & `/r/:code` Bundle Perf | Engineering | `npm run test:phase4` (7/7, Customer chunk 6.55 KB gzip; index.css 14.09 KB gzip; -25 legacy pages) | PASS (Local) |
| Phase 5 Hardening, Rate Limits & Dynamic Plans | Engineering | `npm run test:phase5` (12/12) | PASS (Local) |
| Phase D1 Billing Model, State Machine & Rules | Engineering | `npx tsx tests/phase-d1-billing-model.test.ts` (8/8) | PASS (Local) |
| Part D E2E AutoPay, Webhooks, Dunning, Versioning & Fault Isolation | Engineering | `npx tsx tests/phase-d2-d6-autopay.test.ts` (9/9, mock Cashfree + in-mem Firestore) | PASS (Local) |
| Owner Export/Delete, Admin System Health & Legacy Cleanup | Engineering | `GET /api/auth/export-data`, `POST /api/auth/delete-request`, `GET /api/admin/system-health` | PASS (Local) |
| Cashfree, Security Regression & Standee Admin Suites | Engineering | `npm test` (47/47 & 43/43) + `super-admin-billing-standee.test.ts` (54/54) | PASS (Local) |
| Firestore Rules Production Deploy (incl. Part D collections) | Engineering / Owner | `firebase deploy --only firestore:rules --project localos-ai-prod-saas` | PENDING APPROVAL (`feat/part-d-autopay` uncommitted to prod) |

---

## Gate 2: Staging Verification, Restore Drill & Load Testing
| Item | Owner | Command / Evidence | Status |
| :--- | :--- | :--- | :--- |
| 500 Concurrent QR Scans + 100 Concurrent Review Gens | Engineering | `npx tsx tests/phase-c6-launch-load.test.ts` (3/3) | PASS (Edge Worker Sim) |
| Page 11 Live 500-Draft Staging Firestore Duplicate Test | Engineering / Owner | Requires dedicated Staging Firebase REST credentials | NOT TESTED (Needs Staging Firestore) |
| QR Error-Correction H PNG & SVG Decode Check | Engineering | `qrcode` + `fast-png` + `jsqr` roundtrip in `phase-c6-launch-load.test.ts` | PASS (Local) |
| Enable PITR (7d), Delete Protection & Daily/Weekly Backups | Engineering / Owner | `firebase firestore:databases:update` + `backups:schedules:create` (`88d97676`, `dfbee9f8`) on `localos-ai-prod-saas` | PASS (Live Prod) |
| Live English / Marathi / Hindi AI + Topic-Only Drafts & Telemetry | Engineering | `POST https://qorbiqai.com/api/ai/review-draft` (`attempts: 1`, `ai_daily_metrics/2026-12-22` HTTP 200) | PASS (Live API EN/MR/HI) |
| Lighthouse 4G Audit (Landing Perf 90+, Acc 95+, SEO 95+, LCP < 2.5s) | Engineering | `https://qorbiqai.com/` -> **Perf 98, Acc 100, SEO 100, LCP 2.00s, CLS 0** (`https://qorbiqai.com/r/code_cGCE5A96` -> **Perf 84, Acc 100, SEO 100, CLS 0**) | PASS (Landing Target Met) |
| Separate Staging Firebase + Cloudflare Env | Product Owner | Provision `localos-ai-staging` (`gcloud` CLI not installed; only prod project exists) | PENDING OWNER ACTION |
| Live Cashfree AutoPay Sandbox API (§2a–2h) + Webhook + GST Invoice E2E | Product Owner + Eng | `.env` currently has only Production Cashfree keys (`CASHFREE_SANDBOX_APP_ID` / `CASHFREE_SANDBOX_SECRET_KEY` missing) | NOT TESTED (Needs Cashfree Sandbox Keys) |
| Live Notification Emails (`RESEND_API_KEY`) & Daily Cron (`CRON_SECRET`) | Product Owner + Eng | `POST /api/internal/reconcile-subscriptions` & email delivery verified in mock tests only | NOT TESTED (Secrets not set in prod/staging) |
| Live Manual Customer Onboarding + MFA Enrollment | Product Owner + Eng | `chakankarsai@gmail.com` checked via SA (`mfaEnrolledCount: 0`); enroll MFA before setting `REQUIRE_ADMIN_MFA=true` | NOT TESTED (Needs Owner MFA Enroll) |
| Real Backup Restore Drill on Staging (Record Duration) | Product Owner + Eng | First daily/weekly snapshot pending; requires `gcloud` + separate restricted bucket + staging DB | NOT TESTED (Needs Staging GCP) |

---

## Gate 3: Controlled Pilot (3–5 Real Shops, 7 Days)
| Item | Owner | Verification | Status |
| :--- | :--- | :--- | :--- |
| Onboard 3–5 consenting real local shops | Product Owner | Printed stands deployed, Google Review URLs verified | PENDING PILOT |
| Daily monitoring: errors, duplicate rejections, AI failures | Engineering / Owner | Inspect `/super-admin/ai-usage` (`ai_daily_metrics`) & Cloudflare logs daily | PENDING PILOT |
| Daily funnel review (Scan → Copy → Google Click) | Product Owner | Inspect `/app/analytics` & `/super-admin/analytics` | PENDING PILOT |
| Zero P0/P1 customer-impacting defects over 7 days | Engineering / Owner | Issue log triaged daily | PENDING PILOT |

---

## Gate 4: General Launch & Rollback Readiness
| Item | Owner | Verification | Status |
| :--- | :--- | :--- | :--- |
| Zero open P0/P1 issues | Engineering / Owner | Gate 3 sign-off | PENDING GATE 3 |
| One-command rollback verified (`git revert` / CF rollback) | Engineering | Procedure verified in `docs/RESTORE_RUNBOOK.md` §3 | READY |
| Uptime checks & alerts active (errors, payment, AI spend) | Product Owner | Cloudflare & GCP Monitoring alerts configured | PENDING OWNER ACTION |
| 48-hour launch standby schedule | Product Owner + Eng | Owner + on-call monitor active for 48h post-cutover | PENDING LAUNCH |
