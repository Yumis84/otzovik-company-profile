# P1 company media registration — PG17 evidence and uniqueness supplement

Candidate f7776aee5431e210265ec331edb3521e7ff2742f, exact SQL in company-media-register-static-20261129.md. Synthetic local PG17.11 on existing Windows executable, no staging network/data. Runner C:\Users\Yumis\otzovik-company-media-regression-20261129.py, SHA256 466bb7ab7015dd197f7c1b0db5ded1c67f8b187caf65c0504bb50b348cb6acbd. Process 36564 exit 0, loopback port 49939, instance stopped and temporary directory removed; existing 5432 still listening. Initial pg_ctl capture timed out, scratch instance explicitly stopped and cleaned before rerun. Exact function and trigger, synthetic tables/roles/storage metadata, not actual Storage bytes or signed JWT.

PASS: pre-fix owner 42501; exact forward guard; owner/admin replacement and same-path retry; analyst/foreign 42501; wrong path/kind/traversal/NULL kind/NULL sort 22023; missing object P0002; tombstone 55000; anon denial; direct DML denied; two concurrent READ COMMITTED calls for empty kind and for existing published kind (one published row each, second waited 1.20s); unrelated company/kind preserved; exact rollback restores original MD5 and invoker failure.

FAIL additional diagnostic: two REPEATABLE READ registrations for an empty kind both succeed with two published rows, despite the parent lock. Do not treat this candidate as ready for staging.

## Proposed additional database invariant (review-only, not applied)

Original registration explicitly archives all other published photos of same type; UI displays only one per type. A unique partial index enforces this existing invariant across isolation levels and all writers. Higher isolation concurrent writes may return 23505/40001 rather than silently create duplicate; retry in a fresh transaction. Review product semantics, lock budget, current data and all writers before authorization. No automatic cleanup of historical duplicates; abort if found.

```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $pre$
BEGIN
 IF to_regclass('public.company_media_one_published_kind_idx') IS NOT NULL
 OR EXISTS(SELECT 1 FROM public.company_media WHERE status='published'
           GROUP BY company_id,media_type HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Unexpected company media state'; END IF;
END $pre$;
CREATE UNIQUE INDEX company_media_one_published_kind_idx
 ON public.company_media(company_id,media_type) WHERE status='published';
DO $post$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_index WHERE indexrelid='public.company_media_one_published_kind_idx'::regclass
  AND indrelid='public.company_media'::regclass AND indisunique AND indisvalid AND indisready)
 THEN RAISE EXCEPTION 'Missing unique index'; END IF;
END $post$;
ROLLBACK;
```

Rollback only after confirming exact index definition and owner, in the same reviewed reversible migration pair: DROP INDEX public.company_media_one_published_kind_idx; restore previous RPC body/config/ACL with exact guard. The original registration remains broken while migration 48 stays installed.

Next: test index supplement under actual two-session READ COMMITTED and REPEATABLE READ; require <=1 published row, clean rollback/retry, preserve unrelated rows. Ask CRITIC to review exact function + index as a single candidate; no hosted changes until authorization.
