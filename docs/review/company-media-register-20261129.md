# Company media registration — review-only P1 candidate (2026-11-29)

DO NOT APPLY. This is a proposal for independent CRITIC review and isolated PG17 regression, not an authorized migration. Existing grants, RLS, production, and publication migration 50 remain unchanged.

## Verified staging defect

Target salmcnhexlftrgtiryyo: public.register_my_company_media(uuid,text,text,text,text,integer), owner postgres, SECURITY INVOKER, VOLATILE, search_path="", body MD5 0d7ba2da8ae37c2485d253555432e233. ACL: postgres, authenticated, service_role EXECUTE; anonymous denied. Authenticated has neither table-level nor column-level INSERT/UPDATE on public.company_media after migration 48. The RPC executes UPDATE then INSERT. Therefore the older browser upload PASS cannot establish current registration success. No real upload or mutation was attempted for this diagnosis.

The registration RPC does not serialize same-company replacement: archive old rows, insert new row, with uniqueness only on (company_id,storage_object_name). Two different paths for an initially empty kind may both be published. Current duplicate-kind group count=0. This is a static concurrency finding, not yet a reproduced PG race.

## Exact proposed delta (not executed)

Use current installed definition as the canonical basis. Guard exact original body and metadata, not an older source migration. Keep original argument defaults, JSON return, existing validation, archive/upsert behavior, tombstone trigger and effective EXECUTE permissions. Do not restore direct write grants. Proposed conversion to SECURITY DEFINER is a security-boundary change and explicitly requires review and authorization.

```sql
-- ONLY disposable isolated PG17 after review. Transaction must be rolled back.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $review$
DECLARE
  f regprocedure := 'public.register_my_company_media(uuid,text,text,text,text,integer)'::regprocedure;
  original text;
  revised text;
  needle text := '  v_expected_prefix := p_company_id::text || ''/'' || p_media_type || ''/'';';
  extra text := $extra$
  -- Explicit NULL rejection before privileged Storage existence check.
  IF p_company_id IS NULL OR p_media_type IS NULL OR p_sort_order IS NULL THEN
    RAISE EXCEPTION 'invalid_media_arguments' USING ERRCODE='22023';
  END IF;
  -- The existing owner/admin check runs BEFORE these locks.
  PERFORM 1 FROM public.companies WHERE id=p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.company_memberships
    WHERE company_id=p_company_id AND user_id=v_uid
      AND verification_status='verified' AND role IN ('owner','admin') FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
$extra$;
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_proc WHERE oid=f AND md5(prosrc)='0d7ba2da8ae37c2485d253555432e233'
      AND NOT prosecdef AND proowner='postgres'::regrole
      AND proconfig=ARRAY['search_path=""'] AND provolatile='v'
  ) OR has_function_privilege('anon',f,'EXECUTE')
    OR NOT has_function_privilege('authenticated',f,'EXECUTE')
    OR NOT has_function_privilege('service_role',f,'EXECUTE')
    OR has_any_column_privilege('authenticated','public.company_media','INSERT')
    OR has_any_column_privilege('authenticated','public.company_media','UPDATE')
  THEN RAISE EXCEPTION 'Unexpected installed registration contract'; END IF;
  original := pg_get_functiondef(f);
  IF (length(original)-length(replace(original,needle,'')))/length(needle) <> 1
  THEN RAISE EXCEPTION 'Unexpected insertion site'; END IF;
  revised := replace(original,needle,extra||needle);
  EXECUTE revised;
  ALTER FUNCTION public.register_my_company_media(uuid,text,text,text,text,integer) SECURITY DEFINER;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid=f)
    OR has_function_privilege('anon',f,'EXECUTE')
    OR NOT has_function_privilege('authenticated',f,'EXECUTE')
    OR NOT has_function_privilege('service_role',f,'EXECUTE')
    OR has_any_column_privilege('authenticated','public.company_media','INSERT')
    OR has_any_column_privilege('authenticated','public.company_media','UPDATE')
  THEN RAISE EXCEPTION 'Unexpected post-change boundary'; END IF;
END
$review$;
ROLLBACK;
```

Before converting into an installable migration, pin the resulting exact definition and full ACL/owner/config; use a static explicit function body and guarded rollback, not dynamic definition surgery. Preserve the exact original definition for rollback; simply switching to invoker would leave the registration failure and would not undo the body delta.

## Security and acceptance gates

- Existing owner/admin membership checked before lock; rechecked after company lock and membership share lock. Review this against all actual registration, archive, purge, erasure, publication and membership writers; do not assume the lock ordering is globally safe without analysis.
- Original category allowlist and company/category path prefix remain. Explicit NULL checks prevent weakening the path validation under definer privileges. Verify actual Storage SELECT owner/admin predicate is preserved (bucket + verified company prefix); recheck other policies, actual object metadata and path validation under elevated privileges. No arbitrary paths; no access to private files of another company.
- Run pre-change negative fixture: authenticated verified owner with a separately created disposable Storage object cannot register under revoked DML; record SQLSTATE. No existing photo or real account.
- Exact candidate disposable PG17: owner/admin register and replace; same-path retry; NULL, foreign-company, wrong-kind/path, missing-object and revoked membership deny; analyst/anon deny; direct table DML still denied; purged path cannot reactivate.
- Two simultaneous authenticated same-kind calls with different valid paths, initially empty and with prior published row; require exactly one published row after both complete. Verify other kind and other company unchanged. Test concurrent revoke and purge, no deadlock; record isolation level and lock ordering. Keep existing tests; do not weaken checks.
- Rehearse exact rollback and compare function body/owner/config/ACL and all unaffected rows. Only after independent audit and explicit staging authorization may this be integrated. Then real signed owner UI upload, replace, reload and synthetic cleanup; verify Storage bytes using Storage API, not DELETE FROM storage.objects.
- Separate outstanding P2-5: abandoned upload between Storage upload and registration. This delta does not implement orphan cleanup or safely resolve an ambiguous registration response across reload. No policy relaxation, no automatic deletion and no scope expansion.

Evidence: Hub BLOCKER 9f5aa323-0f06-4dc8-92a8-ed866fe0ae0c; migration49 already applied; 50 exclusively handled by ChatGPT #2. Status: candidate only, runtime regression and independent audit NOT RUN.
