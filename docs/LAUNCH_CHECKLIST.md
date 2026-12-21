# QORBIQ AI — PRODUCTION LAUNCH CHECKLIST (PART C §7)

Every launch gate item has a designated **Owner** and verified **Status / Result**. Production rollout to general availability (Gate 4) is permitted ONLY when Gates 1–3 are `PASS`.

---

## Gate 1: Code Complete & CI Verification
| Item | Owner | Command / Evidence | Status |
| :--- | :--- | :--- | :--- |
| TypeScript Strict (`tsc --noEmit`) | Engineering | `npm run lint` (0 errors) | PASS (Local) |
| Production Vite Bundle + Worker Esbuild | Engineering | `npm run build` + `esbuild` on `functions/api` & `functions/r` | PASS (Local) |
| Phase 1 Security & Rules Lock Check | Engineering | `npm run test:phase1` | PASS (Local) |
| Phase 2 Modular Monolith, RBAC & Fault Isolation | Engineering | `npm run test:phase2` | PASS (Local) |
| Phase 3 AI Uniqueness Gate + CI Reservation Guard | Engineering | `npm run test:phase3` (22/22 incl. CI guard & metrics) | PASS (Local) |
| Phase C2 Multilingual Keywords & Stuffing Detector | Engineering | `npx tsx tests/phase-c2-keywords.test.ts` (5/5) | PASS (Local) |
| Phase C3 Manual Onboarding, MFA & Credit Notes | Engineering | `npx tsx tests/phase-c3-manual-admin.test.ts` (6/6) | PASS (Local) |
| Phase 4 Panels, Scope & `/r/:code` Bundle Perf | Engineering | `npm run test:phase4` (Customer chunk 6.47 KB gzip) | PASS (Local) |
| Phase 5 Hardening, Rate Limits & Dynamic Plans | Engineering | `npm run test:phase5` | PASS (Local) |
| Firestore Rules Emulator / Production Rules Deploy | Engineering / Owner | `firebase deploy --only firestore:rules --project localos-ai-prod-saas` | PASS (Rules Ready) |

---

## Gate 2: Staging Verification, Restore Drill & Load Testing
| Item | Owner | Command / Evidence | Status |
| :--- | :--- | :--- | :--- |
| 500 Concurrent QR Scans + 100 Concurrent Review Gens | Engineering | `npx tsx tests/phase-c6-launch-load.test.ts` | PASS (Edge Worker Sim) |
| QR Error-Correction H PNG & SVG Decode Check | Engineering | `qrcode` + `fast-png` + `jsqr` roundtrip in `phase-c6-launch-load.test.ts` | PASS (Local) |
| Separate Staging Firebase + Cloudflare Env | Product Owner | Provision `localos-ai-staging` + `staging.qorbiqai.com` | PENDING OWNER ACTION |
| Enable PITR (7d) & Daily/Weekly Backups (≤14w) | Product Owner | Run `gcloud firestore` commands in `docs/RESTORE_RUNBOOK.md` | PENDING OWNER ACTION |
| Live Cashfree Sandbox Payment + Webhook + Invoice E2E | Product Owner + Eng | Full checkout with sandbox creds & webhook verification | NOT TESTED (Live Staging) |
| Live English / Marathi / Hindi E2E on Staging | Product Owner + Eng | Interactive browser walkthrough across all 3 languages | NOT TESTED (Live Staging) |
| Live Manual Customer Onboarding + MFA Enrollment | Product Owner + Eng | Enroll Admin MFA (`totp`/`phone`), run 4-step wizard, set `REQUIRE_ADMIN_MFA=true` | NOT TESTED (Live Staging) |
| Real Backup Restore Drill on Staging (Record Duration) | Product Owner + Eng | `gcloud firestore import` -> verify counts & QR resolution -> record minutes | NOT TESTED (Needs Staging GCP) |
| Lighthouse 4G Audit (Perf 90+, Acc 95+, SEO 95+, LCP < 2.5s) | Engineering / Owner | Run Chrome DevTools / PSI against deployed `https://qorbiqai.com/` | NOT TESTED (Live Browser) |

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
