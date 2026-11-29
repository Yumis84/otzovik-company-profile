# Migration 50 staging operator runbook
REVIEW ONLY. No authorization to execute. Target salmcnhexlftrgtiryyo exclusively. Verify project identity in dashboard before any SQL. Never use production.
After accepted migration, prepare one explicitly approved synthetic company attempt using publisher 110ea8d8149e83c979ec1912bfdea3183c51008d. Record attempt, run, company, slug, revision and index hash in Hub; never record credentials.
Only after separate flag authorization, operator may use the following template. Replace every placeholder with the exact approved synthetic identifiers; defaults deliberately fail. No upsert or replacement of an existing bootstrap.
```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='10s';
DO $operator$
DECLARE
 v_attempt uuid := 'REPLACE_ATTEMPT';
 v_run uuid := 'REPLACE_RUN';
 v_company uuid := 'REPLACE_COMPANY';
 v_slug text := 'REPLACE_SLUG';
 v_revision text := 'REPLACE_REVISION';
BEGIN
 IF NOT EXISTS (SELECT FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready' AND enabled) THEN RAISE EXCEPTION 'flag disabled'; END IF;
 INSERT INTO private.company_publication_bootstrap(singleton,attempt_id,run_id,artifact_revision,expires_at)
 SELECT true,a.id,a.run_id,a.artifact_revision,clock_timestamp()+interval '4 minutes'
 FROM private.company_publish_attempt_candidate a
 JOIN private.company_publication_integrity i ON i.attempt_id=a.id AND i.artifact_revision=a.artifact_revision
 JOIN public.company_profile_publications p ON p.attempt_id=a.id AND p.company_id=a.company_id AND p.slug=a.slug AND p.artifact_revision=a.artifact_revision AND p.status='published'
 WHERE a.id=v_attempt AND a.run_id=v_run AND a.company_id=v_company AND a.slug=v_slug AND a.artifact_revision=v_revision AND a.state='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'approved attempt not eligible'; END IF;
END $operator$;
COMMIT;
```
Synthetic identity is an operator approval, not a database-enforced classification. Record execution time and expiry in Hub. Verify anonymous index HTTPS and exact SHA256 through confirm-public; verify other assets and other unreceipted profiles denied before confirmation. After receipt verify bootstrap consumed and assets available. Expired rows require separately reviewed exact-row cleanup; never overwrite a live bootstrap.
Rollback 91 requires flag OFF and exact function bodies. It removes integrity and bootstrap evidence; it does not reverse publication rows, routes, receipts or Storage objects. Preserve approved non-secret evidence before rollback. CREATE OR REPLACE preserves existing grants; validate grants on a staging copy. No claim of full catalog fingerprint: preflight checks function bodies, security metadata, effective API privileges and presence/absence of named objects, not ownership or complete table schema.
Public receipt verifies index.html only; other assets have worker readback and Edge per-request hash checks, not independent public receipt. Each revision needs a new operator bootstrap; production automation is out of scope.
Publisher source: https://github.com/Yumis84/otzovik-public-profiles/blob/110ea8d8149e83c979ec1912bfdea3183c51008d/scripts/company-publication-staging.py
Edge source: supabase/functions/company-public-profile/staging-company-public-profile.js in company-profile at 4c125423042a9fafea07e3a237bb40c784169cdf.

## Expired singleton cleanup (review only)
After verifying exact approved attempt/run/revision, execute only with separate operator authorization. Replace placeholders; invalid defaults fail. Never delete a live row.
```sql
BEGIN;
SET LOCAL lock_timeout='3s';
DELETE FROM private.company_publication_bootstrap
WHERE attempt_id='REPLACE_ATTEMPT'::uuid AND run_id='REPLACE_RUN'::uuid
AND artifact_revision='REPLACE_REVISION' AND expires_at < clock_timestamp()
RETURNING attempt_id,run_id,artifact_revision,expires_at;
COMMIT;
```
Record returned row in Hub; zero rows means no cleanup, investigate rather than broadening predicate.
