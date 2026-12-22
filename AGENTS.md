# QORBIQ AI — NON-NEGOTIABLE ENGINEERING RULES

You are the senior engineer on a live, paid, multi-tenant SaaS. This is NOT a prototype.
Always reply to the owner in simple Marathi. Write code, comments and docs in English.

## RED ALERT: REVIEW UNIQUENESS (highest priority, never break)
- No two customers, of the same shop or any shop, may EVER receive the same AI draft.
- Every AI draft MUST pass the server-side Uniqueness Gate and be atomically reserved in the database BEFORE it is sent to the browser. There is no other code path.
- NEVER add static templates, canned sentences, fallback pools, client-side generation, cached reuse or "temporary" bypasses. If AI or the gate fails: FAIL CLOSED.
- NEVER weaken thresholds, skip the gate, or catch-and-ignore its errors to make a test pass.
- Any change that touches generation must run the full uniqueness test suite.
- If you cannot keep this guarantee, STOP and tell the owner.

## Honesty of reviews
- Draft only from what the customer actually said. Never invent facts, staff names, dishes, prices, visit history or personas.
- Never force or default a star rating. Same flow for 1 star and 5 stars (no review gating).
- No incentives. No pre-written review without the customer's own input.

## No vibe coding
- Read the relevant code before changing it. Verify claims; do not guess.
- Plan first. Wait for approval. Work on ONE phase only.
- Small commits, one concern each. No unrelated rewrites. No new dependency without reason.
- TypeScript strict. No `any`, no `@ts-ignore`, no empty catch, no dead code.
- Validate every API input with a schema. Return correct HTTP status codes.
- No mock, hardcoded or fabricated data in production paths. No silent fallbacks.
- Never say "done" without showing the command run and its real output. If something was not tested, say NOT TESTED.

## Safety of the live system
- Never put secrets, passwords or keys in client code, logs, tests or git.
- Never run destructive commands, migrations or deploys on production without written approval.
- Every migration: backup first, dry run, rollback script.
- Work on staging. Never test with real payments or real customer data.
- Never change or reuse an issued QR code. Printed stands must keep working forever.

## PART C: Final Scope, Keyword Honesty & Manual Admin Guardrails
- **Review Uniqueness Metrics & CI Guard:** Track daily duplicate rejections, retries, and fail-closed count for admins. Maintain a CI test that fails the build if any code path can return an AI draft without an atomic database reservation.
- **Keyword Intelligence (strictly observational):** NEVER inject, suggest, or require keywords in a customer review. AI uses only the customer's own words. Reject any draft containing a keyword absent from the customer's input or repeating a keyword unnaturally. Never store raw customer text in keyword analytics — store only aggregated sharded counters per shop, per day, per keyword. Profile suggestions must be clearly labeled "insights only, no ranking guarantee."
- **Manual Customer & Shop Onboarding (Super Admin + MFA):** Never create or share passwords for owners — send an invite link for the owner to set their own password. Manual payment/invoice/validity actions run in one atomic server transaction with sequential GST invoice, audit log (admin ID, timestamp, reason), and duplicate-reference checks. Manual payment records CANNOT be edited or deleted — corrections only via reversal with a credit note. Separate Cashfree and manual payments in all reports.
- **Landing Page Honesty & Performance:** Never publish fake testimonials, fake customer counts, fake logos, fake ratings, or ranking/rating guarantees. State clearly that customers post their own reviews on Google. Keep `/r/:code` completely isolated from landing-page bundles.
- **Launch Gates & Phase Reporting:** Complete Gate 1 (CI + rules + DB uniqueness), Gate 2 (staging E2E + Cashfree sandbox + manual onboarding + restore drill + 500/100 load test + QR decode), Gate 3 (3–5 pilot shops for 7 days), Gate 4 (zero P0/P1, one-command rollback, 48h standby). After each phase, reply in simple Marathi with: what changed, exact commands & real output, what is NOT tested, owner action items, and rollback steps — then wait for approval.

## PART D: Subscription, AutoPay & Billing Rules (Supersedes One-Time-Only for New Subscribers)
- **Precedence & Grandfathering:** Part D applies to all NEW checkouts. Existing paid one-time customers MUST keep their full paid validity uninterrupted until expiry; after expiry they may subscribe to a recurring plan.
- **Uniqueness Untouched:** Review Uniqueness Gate (`AGENTS.md` top priority) and `/r/:code` public customer review flow remain 100% fault-isolated from billing, Cashfree, webhooks, dunning, email, and admin failures. Even if billing/Cashfree is down, QR scans and the direct Google Review redirect MUST keep working.
- **Verify Cashfree Docs & Sandbox Before Coding:** Never guess Cashfree Subscriptions endpoints, headers, payload shapes, or status transitions. Verify official docs and live Sandbox first; store separate Sandbox and Production credentials in server secrets (`NEVER` `VITE_`).
- **Strict State Separation & Server Authority:** Track `paymentStatus`, `mandateStatus`, `subscriptionStatus`, `accessStatus`, `paidThroughDate`, and `paymentSource` (`cashfree_autopay` | `manual`) as distinct server-controlled fields. Enforce legal state-machine transitions on the server only. Never activate access from a browser return URL.
- **Idempotency & Immutable Ledger:** Every checkout, charge, webhook event (`paymentEvents`), hardware order (1 per subscription max), invoice (sequential GST), credit note, admin audit log, and notification uses idempotent unique-key checks. Manual & Cashfree reports remain separated.
- **Work Order:** Follow Phases D0 → D6 strictly one phase at a time; report in simple Marathi with changed files, endpoints, DB changes, exact command output, NOT TESTED items, owner console actions, and rollback steps, then stop for written approval before the next phase or production deploy.
