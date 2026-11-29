# Migration 50 — staging operator review only

NO-GO for execution until coordinator approval. Target salmcnhexlftrgtiryyo only; independently verify project identity in the connection UI. Never execute on production.

After prepare, use the approved synthetic company, exact attempt/run/revision from worker output. Record those identifiers and operator approval in Hub before opening the window. Do not use real company data. The following template deliberately has invalid placeholders. Replace all four with reviewed values; do not enable the flag in this transaction.

```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $bootstrap$
DECLARE n integer;
BEGIN
 INSERT INTO private.company_publication_bootstrap(singleton,attempt_id,run_id,artifact_revision,expires_at)
 SELECT true,a.id,a.run_id,a.artifact_revision,clock_timestamp()+interval '3 minutes'
 FROM private.company_publish_attempt_candidate a
 JOIN private.company_publication_integrity i ON i.attempt_id=a.id AND i.artifact_revision=a.artifact_revision
 JOIN public.company_profile_publications p ON p.attempt_id=a.id AND p.company_id=a.company_id AND p.slug=a.slug AND p.artifact_revision=a.artifact_revision AND p.status='published'
 WHERE a.id='APPROVED_ATTEMPT'::uuid AND a.run_id='APPROVED_RUN'::uuid
 AND a.company_id='APPROVED_SYNTHETIC_COMPANY'::uuid AND a.artifact_revision='APPROVED_REVISION' AND a.state='published';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'expected exactly one synthetic attempt'; END IF;
END $bootstrap$;
COMMIT;
```

No overwrite of an existing singleton. Expired row requires separately reviewed cleanup. Flag activation requires separate authorization. Verify anonymous index HTTPS and exact SHA256, confirm receipt, check bootstrap consumed, then check other assets and unrelated profile denial. Record HTTP evidence without secrets. Public receipt attests index only; worker checks private bytes of all artifacts. Each new revision requires operator bootstrap; not a scalable production path.

Rollback: flag must be OFF; preserve evidence before approval. Rollback drops integrity/bootstrap and claim_one, restores old function bodies, does not reverse publication rows, routes, receipts or Storage objects. CREATE OR REPLACE preserves existing grants; verify ACL after rollback on isolated copy. Do not re-enable old resolver without separate review. Preflight checks exact bodies, security-definer/search_path, effective API role privileges, absence of new objects and presence of route/receipt tables; not a complete owner/schema/ACL fingerprint.

Publisher source: https://github.com/Yumis84/otzovik-public-profiles/tree/110ea8d8149e83c979ec1912bfdea3183c51008d
Edge source: https://github.com/Yumis84/otzovik-company-profile/tree/4c125423042a9fafea07e3a237bb40c784169cdf/supabase/functions/company-public-profile
