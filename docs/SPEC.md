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
