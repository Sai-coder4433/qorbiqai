# QORBIQ AI — PRODUCTION SPEC

## 0. Context
Multi-tenant SaaS for local Indian businesses. A customer scans a QR or taps NFC, shares a real experience in English, Marathi or Hindi, gets an optional AI-polished draft, edits it, copies it and posts it on Google themselves.
Stack: React + Vite + TypeScript, Cloudflare Pages Functions, Firebase Auth, Firestore, Cashfree (one-time plans: INR 1800 / 180 days, INR 2999 / 365 days, no auto-renew).
An audit of commit 8133137 reported the issues below. RE-VERIFY each against the current code before fixing, and report which are confirmed, already fixed or wrong.

## 1. Known issues
P0: hardcoded admin credentials in the client bundle; payment verification accepts any id containing "test"; webhook signature not verified; owners can write paymentStatus, validUntil and role; no JWT verification on Edge APIs; private invoices and businesses readable without login; any user can read all scan events and review data; syntax error breaks deploy; Express backend not connected (70+ routes 404); static review templates.
P1: re-fetch loop in business-context; unpaid shops default to paid; fake analytics and invoices; unknown QR code returns another shop; punctuation stripped from reviews; missing indexes; no rate limiting. P2: 2.69 MB single bundle.

## 2. Architecture
- ONE production backend: Cloudflare Workers/Pages Functions. Port the needed Express routes into it, module by module (auth, shops, qr, reviews, billing, admin, crm). Delete the old server only after parity tests pass. No 2,000-line catchall file.
- Layers: route -> validation -> auth -> service -> repository. Shared zod schemas.
- Firestore stays the source of truth. Do not switch databases without approval.
- One Durable Object per shop serializes the similarity check and reservation.
- Queues for email, invoice PDF and analytics aggregation. Idempotency keys on all payment and generation writes.
- Environments: local, staging, production with separate projects and keys.

## 3. Security
- Verify Firebase ID token on every private API (signature, issuer, audience, expiry).
- Roles via custom claims set only by the server: owner, sales, support, super_admin. MFA for all admin accounts.
- Every query is scoped by the verified owner id. Write cross-tenant attack tests.
- Firestore rules: deny by default. Clients cannot write payment, plan, role, counters, fingerprints or audit logs. Test rules in the emulator.
- Public endpoints: Turnstile, rate limit per IP, per QR and per shop, daily AI spend cap per shop, body size limits.
- CORS allowlist, CSP, HSTS, secure headers. Escape all user content.
- Treat customer text as untrusted data inside the AI prompt; block prompt injection, abuse, phone numbers and links in output.
- Secrets in Cloudflare secrets only. Dependency and secret scanning in CI.
- Immutable audit log for every admin action. Do not log tokens or full IP addresses.

## 4. Review engine
Input: rating chosen by customer (no default), customer's own words or voice transcript (required for AI drafting), optional neutral question chips, language, length.
Topic chips never become claims unless the customer's words support them.
Variation may change only style: sentence order, opening type, register, rhythm.
Do not rely on temperature/top_p. Keep . , ! ? and the danda.
Models: configurable by env; primary gemini-3.5-flash-lite, fallback gemini-3.8-flash. Check the official model list before coding. Test Marathi and Hindi quality.

Uniqueness Gate (server only):
1. Normalize: Unicode NFC, lowercase, remove punctuation, emoji, zero-width chars.
2. SHA-256 of full text: globally unique, create-only document.
3. SHA-256 of each sentence with 5+ words: globally unique.
4. MinHash (128 permutations) on character 5-grams, LSH 32 bands x 4 rows, searched across all shops. Reject estimated Jaccard > 0.50 (calibrate).
5. Against the last 200 drafts of the shop: word 3-gram Jaccard > 0.25 rejects (calibrate).
6. Opening 4 words must not repeat within the last 50 drafts of the shop.
7. Reserve all fingerprints in ONE atomic commit with exists=false preconditions. Conflict = reject and regenerate.
8. Max 3 attempts, then fail closed: show the customer's own words and the Google link.
9. Same session + same request id returns the same draft (retry safety). One draft is bound to one session only.
Fingerprints are never deleted. Log rejection reason, attempts, latency, cost.

## 5. QR and NFC
- https://qorbiqai.com/r/{code}; code is random, at least 8 characters, immutable.
- Edge lookup, works on slow mobile networks. Unknown code = 404 page, never another shop.
- States: active, paused, disabled, expired. Expired: 14-day grace, then a simple page with the shop's direct Google review link (confirm this rule with the owner).
- Redirect only to validated Google review domains (no open redirect).
- Scan logging never blocks the response. Count unique and total scans separately.
- Downloads: PNG, SVG, print PDF with error correction level H. Test by decoding them.

## 6. Payments and invoices
- Activation ONLY from a signature-verified Cashfree webhook or a server-to-server order status check. Verify amount, currency, order and shop. Process each event once.
- Renewal adds days to the later of today or current expiry. Daily reconciliation job.
- Invoices created on the server with sequential numbers; never synthesized in the client.

## 7. Panels
Build exactly the sections and release split in section 8. Every screen needs loading, empty, error and permission-denied states, mobile layout, and real data only. Hide unfinished sections.

## 8. Scope
Release 1: public site and legal pages; auth; My Shops; onboarding wizard; shop dashboard; analytics funnel; review page settings and preview studio; QR/NFC; billing and invoices; settings and support; customer review page; admin overview, shops, payments, invoices, plans, QR registry, AI usage, audit logs, system health; contact lead.
Release 2: standee store and orders; sales CRM; employees; advanced analytics.

## 9. Data protection
- Firestore point-in-time recovery plus daily and weekly scheduled backups; verify the current limits in official docs. Weekly export to a separate restricted bucket.
- Write a restore runbook and perform a real restore drill on staging before launch.
- Retention rules, data export and deletion requests, clear consent notice.

## 10. Performance, reliability, quality
- Customer route lazy-loaded, initial JS under 80 KB gzip, LCP under 2.5 s on 4G.
- Pre-aggregated counters (sharded); paginate every list; no full collection scans.
- Error tracking, structured logs, uptime checks, alerts for payment failures, AI failures, error rate and spend.
- CI blocks merge on: typecheck, lint, unit, integration, rules tests, e2e, build.
- One-command rollback. Feature flags for risky changes.

## 11. Part C — Review Uniqueness Enforcement & Admin Telemetry
- Uniqueness Gate and atomic database reservation are mandatory across every generation path; zero static templates or fallback pools; fail closed if AI or the gate fails.
- Track daily admin telemetry: duplicate rejections, retry counts, and fail-closed occurrences per day (surfaced in Super Admin AI Usage / Overview).
- Enforce a CI test that fails the build if any generation code path can return a draft without atomic reservation in Firestore.

## 12. Part C — Keyword Intelligence (Observational Analytics Only)
- **Strict Grounding:** NEVER inject, suggest, or require keywords in customer reviews. Reject any AI draft where a keyword appears that was absent from the customer's input, or where a keyword is repeated unnaturally (stuffing detector).
- **Neutral Customer Prompts:** Customer review page may show neutral prompts (e.g. "What did you order or use?") but never "mention X".
- **Privacy-Preserving Extraction:** Extract keywords from the customer's own input across English, Marathi, and Hindi (handling spelling and script variants). Store ONLY aggregated sharded counters per shop, per day, and per keyword (plus rating sum/count and language split) — NEVER store raw customer text in keyword analytics.
- **Owner Dashboard ("What customers talk about"):** Top keywords, count, 7/30-day trend, average rating associated with each keyword, and language split.
- **Profile Suggestions:** Generate Google Business Profile description and services wording suggestions from the shop's real top keywords for owner review and manual copy. Label clearly: *"Insights only — no Google ranking guarantee."*
- **Super Admin Keyword Analytics:** Usage per keyword across shops and categories, trends, stuffing-detector hits, and curated category keyword lists.
- **Optional (Release 2):** Public shop page `/s/{slug}` with real business info only and `schema.org/LocalBusiness` structured data (no fake reviews or fabricated numbers).

## 13. Part C — Super Admin Manual Customer & Shop Onboarding
- Requires Super Admin authentication with **MFA** (`amr` / MFA claim verification).
- **4-Step Atomic Wizard:**
  1. **Owner:** Find existing owner or create owner record and send official Firebase password-setup/invite link. Never create or share passwords.
  2. **Shop:** Name, category, address, validated Google Review URL, logo, supported languages, topics; generates immutable permanent `/r/{code}` QR code.
  3. **Plan & Payment:** 180 or 365 days; mode (`cash`, `upi`, `bank_transfer`, `cheque`, `other`); amount; GST breakdown; payment date; reference number; proof upload; reason; optional sales employee attribution.
  4. **Review & Confirm:** Single atomic server transaction creates payment record (`type: "manual"`), sequential GST invoice, activates shop validity from the chosen start date, writes immutable audit log, and triggers invoice/invite emails.
- **Strict Guardrails:** Manual payment/invoice records are immutable (no edit/delete); corrections require a reversal + credit note. Duplicate-check on payment reference number. Optional second-admin approval threshold above a configurable amount. Reports strictly separate Cashfree vs manual payments. Every action records `adminUid`, timestamp, and reason.
- **Additional Lifecycle Actions:** Extend/renew validity, pause/resume shop, reissue physical QR stand (keeping the exact same `uniqueCode`), read-only owner dashboard view, and invoice export (CSV/PDF).

## 14. Part C — Admin & Owner Panel Completeness
- Every screen in Super Admin and Owner panels must operate end-to-end on real server/Firestore data with explicit loading, empty, error, and permission-denied states, search, filters, and server/client pagination.
- Keep unfinished Release 2 modules hidden per Section 8 (`ENABLE_RELEASE_2`).

## 15. Part C — Premium Landing Page
- Premium SaaS design (non-template aesthetic, built using the `frontend-design` skill where available).
- **Sections:** Hero with live QR-to-review demo animation; 3-step How It Works; animated feature cards; Languages (English, Marathi, Hindi); Analytics & Keyword Insights preview; Supported business categories; Pricing (INR 1,800 / 180 Days & INR 2,999 / 365 Days, One-Time Payment, No Auto-Renew); FAQ; Contact form; Footer with legal links.
- **Motion & Performance:** Scroll reveals, hover lift, animated counters, gradient accents; respect `prefers-reduced-motion`; animate only `transform` and `opacity`. Mobile-first, below-the-fold lazy loading, Lighthouse targets (Performance 90+, Accessibility 95+, SEO 95+), LCP < 2.5s on 4G. Landing code must NEVER load on `/r/:code`.
- **Content Integrity:** Zero fake testimonials, fake customer counts, fake logos, fake ratings, or Google ranking/rating guarantees. State clearly that customers post their own reviews directly on Google.
- **Localization & SEO:** English, Marathi, and Hindi text support; per-page titles, meta tags, Open Graph, `sitemap.xml`, `robots.txt`, structured data.

## 16. Part C — Security, Database & Backups
- Server-side auth, ownership verification, deny-by-default rules, rate limits + Turnstile on public endpoints, Cloudflare secrets only, Admin MFA, immutable audit logs.
- Enable Firestore PITR + daily/weekly scheduled backups (verify current GCP/Firebase limits in official docs) + weekly export to a separate restricted bucket + documented & timed restore drill on staging.
- Separate staging and production Firebase/Cloudflare environments with monitoring, uptime checks, and alerts for errors, payment failures, AI failures, and spend.
- Fault isolation: QR scan and direct Google Review redirect must keep working even when AI, analytics, email, or admin subsystems fail.

## 17. Part C — Launch Gates & Checklist
- **Gate 1 (Code Complete):** CI green, security checklist passed, Firestore rules tests passed, uniqueness suite passed against real Firestore.
- **Gate 2 (Staging):** Full E2E in English/Marathi/Hindi, Cashfree sandbox payment + webhook + invoice, manual customer onboarding flow, real backup restore drill, load test (500 concurrent QR scans + 100 concurrent review generations), QR PNG/SVG/PDF decode verification.
- **Gate 3 (Pilot):** 3–5 real consenting shops for 7 days with daily funnel, error, duplicate-rejection, and AI-failure monitoring.
- **Gate 4 (Launch):** Zero P0/P1 open, tested one-command rollback, owner 48-hour standby, completed `docs/LAUNCH_CHECKLIST.md` with owner and result for every item.

## 18. Part C — Phase Reporting Standard
- After every phase, report in simple Marathi: what changed, exact commands run with real output, what is NOT tested, owner action items, and rollback steps, then stop and wait for approval.

---

## PART D — SUBSCRIPTION, AUTOPAY, HARDWARE & BILLING SPEC

### 19. Part D §0 — Precedence & Grandfathering
- Replaces the earlier Section 0 / Section 15 *"one-time only, no auto-renew"* model for **all NEW customers**.
- **Existing one-time customers** retain their paid validity uninterrupted until their `validUntil` expires (never cut short). After expiry they may subscribe to a recurring AutoPay plan (or renew via manual Super Admin entry).
- Synchronize policy copy & UX across Section 6, `TermsPage`, `SubscriptionTermsPage`, `RefundPolicyPage`, `PrivacyPolicyPage`, `PricingPage`, `BillingPage`, `SalesCrmPage` (`expiring subscriptions`), and invoice templates.

### 20. Part D §1 — Versioned Recurring Plans
- Stored in Firestore (`subscription_plans` + `subscription_plan_versions`), never hardcoded on the client; server validates `planId`, version, price, and interval on every call.
- Default seeded plans (GST-inclusive by default, configurable):
  1. **Monthly:** ₹299 / every 1 month (`1 MONTH`), AutoPay ON, dynamic QR + NFC included; **Hardware eligibility:** ships after the **2nd successful recurring debit**.
  2. **Six Months:** ₹1,699 / every 6 months (`6 MONTH`), AutoPay ON, dynamic QR + NFC included; **Hardware eligibility:** ships after verified activation.
  3. **Annual:** ₹2,999 / every 12 months (`1 YEAR` / `12 MONTH`), AutoPay ON, dynamic QR + NFC included; **Hardware eligibility:** ships after verified activation.
- **Versioning:** Any change to price, interval, or benefits creates a NEW version + a NEW Cashfree plan (`plan_id`). Existing subscribers remain bound to their subscribed version/Cashfree plan unless explicitly approved by the customer.
- Super Admin controls: create, edit (as new version), hide, feature, archive, set `maxCycles`, toggle `qrIncluded` / `nfcIncluded`, and configure `hardwareEligibilityRule`.

### 21. Part D §3–4 — Separated State Model, State Machine & Subscribe Flow
- **Distinct Server Fields:** `paymentStatus`, `mandateStatus`, `subscriptionStatus`, `accessStatus`, `paidThroughDate`, `paymentSource` (`"cashfree_autopay"` | `"manual"`).
- **Subscription State Machine:** Legal server-enforced transitions across `PENDING`, `AUTHORIZATION_PENDING`, `ACTIVE`, `PAYMENT_FAILED`, `PAST_DUE`, `CANCEL_REQUESTED`, `CANCELLED`, `EXPIRED`, `SUSPENDED`. Illegal transitions are rejected and logged.
- **Access Computation:** Computed strictly from verified `paidThroughDate`, active grace period (default 7 days), and suspension flag. Failed debits never grant open-ended access; cancellation halts future debits while preserving access through `paidThroughDate`.
- **Manual Onboarding Integration:** Super Admin manual payments (`paymentSource: "manual"`, no mandate) share the same `customer_entitlements` and sequential GST invoice pipeline, while remaining segregated in financial reports.
- **Subscribe Flow:** Pricing -> Subscribe -> Auth -> Business Onboarding -> Explicit AutoPay Consent capture (`amount`, frequency, 1st/next debit date, cancellation/refund summary, timestamp, terms version) -> Server Cashfree Subscription creation (idempotent per user/plan/attempt) -> Mandate checkout -> Signed webhook + S2S status verification -> Dashboard. Never activate from browser return URL alone.

### 22. Part D §5–6 — Webhooks, Reconciliation & Failed-Payment Dunning
- Verify `x-webhook-signature` on **raw** HTTP body using HMAC-SHA256 + `CASHFREE_SECRET_KEY`; reject invalid signatures with `401` and sanitized logs.
- Persist every event first in `paymentEvents` using a create-only unique key; duplicate deliveries acknowledge `200` cleanly; handle late/out-of-order events safely.
- Scheduled daily reconciliation + on-demand Super Admin reconciliation compare non-final subscriptions and recent payments with Cashfree S2S APIs and log corrections + alerts.
- **Dunning:** Configurable grace period (default 7 days) & retry policy (leverage Cashfree automatic UPI AutoPay retries; documented retry API only where supported). Send customer alerts for payment failure, retry scheduled, grace ending, and limited access. After grace ends, `accessStatus` becomes limited and QR follows Section 5 (`direct Google review link` while printed code stays permanently valid).

### 23. Part D §7–10 — Super Admin, Customer My Subscription, Invoices & Hardware
- **Super Admin (`/super-admin/subscriptions`, MFA + server role):** Live metrics (subscribers, active, pending mandates, failed, cancelled, expired, MRR, ARR, upcoming renewals, failure rate), search/filter/detail timeline, audited & confirmed actions (cancel, request customer-approved plan change, retry eligible debit, suspend/restore, manual extend, add note), billing settings (env, grace, retry, templates — zero secrets).
- **Customer (`My Subscription`):** Current plan, statuses, mandate details, payment history, sequential GST invoices (and credit notes on reversals/refunds, immutable once issued), hardware order tracking (`Pending` -> `Processing` -> `Dispatched` -> `Delivered` + courier/tracking), cancel AutoPay (confirmed with Cashfree), and customer-approved upgrade/downgrade flow.
- **Hardware Fulfillment:** Maximum ONE hardware order per subscription enforced via create-only unique key once plan eligibility is met (`activation` for 6m/12m, `2nd paid recurring debit` for Monthly). Validates shipping address + phone; QR code never changes.

### 24. Part D §11–16 — Data, Security, Fault Isolation, Notifications & Testing
- Firestore collections with `ownerId` + `businessId` and server-only writes on entitlements, payment/mandate statuses, `paymentEvents`, `hardware_orders`, `billing_settings`, `consent_records`, and `admin_audit_logs`; verified via cross-tenant Firestore rules tests.
- Complete fault isolation from QR scan + review uniqueness modules (proven by dependency-off tests).
- Deduplicated transactional notifications (Email, and SMS/WhatsApp only if configured) covering full subscription + hardware lifecycle (including 24h bank PDN disclosure).
- Rollout strictly phased (`D0` Audit & Cashfree verification -> `D1` Data/State/Rules -> `D2` Cashfree & Webhooks -> `D3` Customer Subscribe & My Subscription -> `D4` Super Admin -> `D5` Invoices/Hardware/Notifications -> `D6` Dunning/Reconciliation/E2E) with written owner approval between every phase and before production deploy.
