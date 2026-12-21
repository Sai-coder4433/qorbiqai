# Qorbiq AI — Firestore Backup, Restore & Rollback Runbook

## 1. Point-in-Time Recovery (PITR) & Scheduled Backups

Verified against official Google Cloud Firestore limits:
- **PITR:** Maximum **7-day** continuous recovery window at **1-minute granularity** (document versions retained up to 7 days from enablement).
- **Scheduled Backups:** Maximum **2 backup schedules per database** (**1 daily** + **1 weekly**), with a **maximum supported retention period of 14 weeks**.
- **Weekly Restricted Export:** Export weekly snapshots to a separate GCS bucket with Uniform Bucket-Level Access and retention lock on both `staging` and `production` projects.

```bash
# 1. Enable PITR on production Firestore
gcloud firestore databases update \
  --database="(default)" \
  --enable-pitr \
  --project=localos-ai-prod-saas

# 2. Create restricted backup bucket (asia-south1 / uniform bucket-level access, retention lock)
gcloud storage buckets create gs://qorbiq-ai-firestore-backups-restricted \
  --project=localos-ai-prod-saas \
  --location=asia-south1 \
  --uniform-bucket-level-access \
  --retention-period=30d

# 3. Daily & weekly scheduled backup cron schedules (Firebase / Cloud Firestore Backups)
gcloud firestore backups schedules create \
  --database="(default)" \
  --recurrence=daily \
  --retention=7d \
  --project=localos-ai-prod-saas

gcloud firestore backups schedules create \
  --database="(default)" \
  --recurrence=weekly \
  --retention=12w \
  --day-of-week=SUNDAY \
  --project=localos-ai-prod-saas

# 4. Ad-hoc managed export prior to any destructive migration or schema change
gcloud firestore export gs://qorbiq-ai-firestore-backups-restricted/pre-migration-$(date -u +%Y%m%dT%H%M%SZ) \
  --project=localos-ai-prod-saas
```

> **NEVER delete `review_fingerprints`, `sentence_fingerprints`, `minhash_buckets`, or `audit_logs`** during restores or cleanup scripts. Uniqueness fingerprints and admin audit trails are append-only.

---

## 2. Pre-Launch Staging Restore Drill (Mandatory Before Production Cutover)

1. Export a point-in-time snapshot from the source project to the restricted bucket (or select the latest daily backup).
2. Import into a dedicated **staging** Firestore database / project (never overwrite production directly without verification):

```bash
# Restore exported snapshot into staging
gcloud firestore import gs://qorbiq-ai-firestore-backups-restricted/<EXPORT_PREFIX> \
  --project=localos-ai-staging
```

3. Verify post-restore integrity on staging:
   - Deploy `firestore.rules` and `firestore.indexes.json` to staging:
     ```bash
     firebase deploy --only firestore:rules,firestore:indexes --project localos-ai-staging
     ```
   - Verify active QR codes resolve to the exact shop and Google Review URL (`GET /api/public/qr-lookup/:code`).
   - Verify `review_fingerprints` and `sentence_fingerprints` document counts match pre-export counts so no previously issued AI draft can ever be re-issued.
   - Verify authenticated owner login -> `/app` -> `/app/shops/:id/dashboard`, `/app/invoices`, and Super Admin `/super-admin` overview.

---

## 3. One-Command Production Rollback

### Application & Edge Functions (Cloudflare Pages)
1. **Git Rollback:**
   `git revert <commit_sha>` or re-deploy the previous known-good Pages deployment in Cloudflare Dashboard (**Workers & Pages -> qorbiqai -> Deployments -> Rollback to this deployment**).
2. **Feature Flag Kill Switch (Release 2):**
   `ENABLE_RELEASE_2` remains `false` in `src/AppAuthenticatedShell.tsx` and `src/components/super-admin/SuperAdminLayout.tsx`.
3. **Standalone QR Worker Isolation:**
   Because `functions/r/[[catchall]].ts` has zero imports from `functions/api/`, even an API incident will not break `/r/:code?direct=1` redirects.
