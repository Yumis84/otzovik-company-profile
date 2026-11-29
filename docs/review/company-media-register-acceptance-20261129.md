# Staging photo registration acceptance — exact read-only gates

Target ONLY salmcnhexlftrgtiryyo. Atomic candidate 32c45a41 unchanged. Do not apply before independent CRITIC and explicit authorization. Read-only gates below are extracted from the exact candidate, not another migration. Run preflight immediately before authorized application, then postflight immediately after, before any QA writes. Compare all row fingerprints/counts and orphan metadata counts between both runs. Earlier baseline ae7cbbd2: 3 rows / 1 published / 0 tombstones / MD5 4a1b37b772441ddde9d0e02379f1dade; if changed, establish fresh baseline and explain any expected fixture changes. No raw row contents or credentials in evidence.

## Preflight
```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
DO $guard$
DECLARE f regprocedure := 'public.register_my_company_media(uuid,text,text,text,text,integer)'::regprocedure;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND NOT prosecdef
      AND proowner='postgres'::regrole AND proconfig=ARRAY['search_path=""'] AND provolatile='v'
      AND prosrc=$expected$
declare
  v_uid uuid := auth.uid();
  v_media public.company_media%rowtype;
  v_expected_prefix text;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode='42501'; end if;
  if p_media_type not in ('logo','cover','interior','exterior','products','team') then
    raise exception 'invalid_media_type' using errcode='22023';
  end if;
  if p_sort_order < 0 then raise exception 'invalid_sort_order' using errcode='22023'; end if;
  if not exists (
    select 1 from public.company_memberships cm
    where cm.company_id=p_company_id and cm.user_id=v_uid
      and cm.verification_status='verified' and cm.role in ('owner','admin')
  ) then raise exception 'forbidden' using errcode='42501'; end if;

  v_expected_prefix := p_company_id::text || '/' || p_media_type || '/';
  if p_storage_object_name is null or length(p_storage_object_name)>1024
     or p_storage_object_name not like v_expected_prefix || '%'
     or p_storage_object_name like '%..%' or p_storage_object_name like '%\\%'
  then raise exception 'invalid_storage_object_name' using errcode='22023'; end if;

  if not exists (
    select 1 from storage.objects so
    where so.bucket_id='company-media' and so.name=p_storage_object_name
  ) then raise exception 'storage_object_not_found' using errcode='P0002'; end if;

  update public.company_media
     set status='archived', updated_at=now()
   where company_id=p_company_id and media_type=p_media_type
     and status='published' and storage_object_name<>p_storage_object_name;

  insert into public.company_media(
    company_id,storage_object_name,media_type,status,sort_order,alt_text,caption,updated_at
  ) values (
    p_company_id,p_storage_object_name,p_media_type,'published',p_sort_order,
    nullif(btrim(p_alt_text),''),nullif(btrim(p_caption),''),now()
  )
  on conflict (company_id,storage_object_name)
  do update set media_type=excluded.media_type,status='published',
    sort_order=excluded.sort_order,alt_text=excluded.alt_text,
    caption=excluded.caption,updated_at=now()
  returning * into v_media;

  return jsonb_build_object(
    'id',v_media.id,'company_id',v_media.company_id,
    'object_name',v_media.storage_object_name,'type',v_media.media_type,
    'status',v_media.status,'sort_order',v_media.sort_order,
    'alt',v_media.alt_text,'caption',v_media.caption,'updated_at',v_media.updated_at
  );
end;
$expected$ AND proacl = '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'::aclitem[])
    OR has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE')
    OR NOT has_function_privilege('service_role',f,'EXECUTE')
    OR has_any_column_privilege('authenticated','public.company_media','INSERT')
    OR has_any_column_privilege('authenticated','public.company_media','UPDATE')
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.company_media'::regclass AND relrowsecurity AND NOT relforcerowsecurity AND relowner='postgres'::regrole)
  THEN RAISE EXCEPTION 'Unexpected company-media registration boundary'; END IF;
END
$guard$;
DO $pre$
BEGIN
 IF to_regclass('public.company_media_one_published_kind_idx') IS NOT NULL
 OR EXISTS(SELECT 1 FROM public.company_media WHERE status='published'
           GROUP BY company_id,media_type HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Unexpected company media state'; END IF;
END $pre$;
SELECT count(*) AS media_rows,md5(coalesce(string_agg(to_jsonb(m)::text, E'\n' ORDER BY m.id),'')) AS media_fingerprint,count(*) FILTER(WHERE status='published') AS published,count(*) FILTER(WHERE purge_requested_at IS NOT NULL) AS tombstones FROM public.company_media m;
SELECT count(*) AS orphan_storage_metadata FROM storage.objects o WHERE o.bucket_id='company-media' AND NOT EXISTS(SELECT 1 FROM public.company_media m WHERE m.storage_object_name=o.name);
ROLLBACK;
```

## Postflight
```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
DO $guard$
DECLARE f regprocedure := 'public.register_my_company_media(uuid,text,text,text,text,integer)'::regprocedure;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef
      AND proowner='postgres'::regrole AND proconfig=ARRAY['search_path=""'] AND provolatile='v'
      AND prosrc=$expected$
declare
  v_uid uuid := auth.uid();
  v_media public.company_media%rowtype;
  v_expected_prefix text;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode='42501'; end if;
  if p_media_type not in ('logo','cover','interior','exterior','products','team') then
    raise exception 'invalid_media_type' using errcode='22023';
  end if;
  if p_sort_order < 0 then raise exception 'invalid_sort_order' using errcode='22023'; end if;
  if not exists (
    select 1 from public.company_memberships cm
    where cm.company_id=p_company_id and cm.user_id=v_uid
      and cm.verification_status='verified' and cm.role in ('owner','admin')
  ) then raise exception 'forbidden' using errcode='42501'; end if;

  IF p_company_id IS NULL OR p_media_type IS NULL OR p_sort_order IS NULL THEN
    RAISE EXCEPTION 'invalid_media_arguments' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.companies WHERE id=p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.company_memberships
    WHERE company_id=p_company_id AND user_id=v_uid AND verification_status='verified'
      AND role IN ('owner','admin') FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;

  v_expected_prefix := p_company_id::text || '/' || p_media_type || '/';
  if p_storage_object_name is null or length(p_storage_object_name)>1024
     or p_storage_object_name not like v_expected_prefix || '%'
     or p_storage_object_name like '%..%' or p_storage_object_name like '%\\%'
  then raise exception 'invalid_storage_object_name' using errcode='22023'; end if;

  if not exists (
    select 1 from storage.objects so
    where so.bucket_id='company-media' and so.name=p_storage_object_name
  ) then raise exception 'storage_object_not_found' using errcode='P0002'; end if;

  IF EXISTS (SELECT 1 FROM public.company_media m
    WHERE m.company_id=p_company_id AND m.storage_object_name=p_storage_object_name
      AND m.purge_requested_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Photo path was permanently retired' USING ERRCODE='55000';
  END IF;

  update public.company_media
     set status='archived', updated_at=now()
   where company_id=p_company_id and media_type=p_media_type
     and status='published' and storage_object_name<>p_storage_object_name;

  insert into public.company_media(
    company_id,storage_object_name,media_type,status,sort_order,alt_text,caption,updated_at
  ) values (
    p_company_id,p_storage_object_name,p_media_type,'published',p_sort_order,
    nullif(btrim(p_alt_text),''),nullif(btrim(p_caption),''),now()
  )
  on conflict (company_id,storage_object_name)
  do update set media_type=excluded.media_type,status='published',
    sort_order=excluded.sort_order,alt_text=excluded.alt_text,
    caption=excluded.caption,updated_at=now()
  returning * into v_media;

  return jsonb_build_object(
    'id',v_media.id,'company_id',v_media.company_id,
    'object_name',v_media.storage_object_name,'type',v_media.media_type,
    'status',v_media.status,'sort_order',v_media.sort_order,
    'alt',v_media.alt_text,'caption',v_media.caption,'updated_at',v_media.updated_at
  );
end;
$expected$ AND proacl = '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'::aclitem[])
    OR has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE')
    OR NOT has_function_privilege('service_role',f,'EXECUTE')
    OR has_any_column_privilege('authenticated','public.company_media','INSERT')
    OR has_any_column_privilege('authenticated','public.company_media','UPDATE')
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.company_media'::regclass AND relrowsecurity AND NOT relforcerowsecurity AND relowner='postgres'::regrole)
  THEN RAISE EXCEPTION 'Unexpected company-media registration boundary'; END IF;
END
$guard$;
DO $index_guard$
BEGIN
 IF NOT EXISTS (
 SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
 JOIN pg_am a ON a.oid=c.relam
 WHERE i.indexrelid=to_regclass('public.company_media_one_published_kind_idx')
 AND i.indrelid='public.company_media'::regclass
 AND c.relowner='postgres'::regrole AND a.amname='btree'
 AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
 AND i.indnkeyatts=2 AND i.indnatts=2 AND i.indexprs IS NULL
 AND pg_get_indexdef(i.indexrelid,1,true)='company_id'
 AND pg_get_indexdef(i.indexrelid,2,true)='media_type'
 AND pg_get_expr(i.indpred,i.indrelid)='(status = ''published''::text)'
 ) THEN RAISE EXCEPTION 'Unexpected company_media uniqueness invariant'; END IF;
END $index_guard$;
SELECT count(*) AS media_rows,md5(coalesce(string_agg(to_jsonb(m)::text, E'\n' ORDER BY m.id),'')) AS media_fingerprint,count(*) FILTER(WHERE status='published') AS published,count(*) FILTER(WHERE purge_requested_at IS NOT NULL) AS tombstones FROM public.company_media m;
SELECT count(*) AS orphan_storage_metadata FROM storage.objects o WHERE o.bucket_id='company-media' AND NOT EXISTS(SELECT 1 FROM public.company_media m WHERE m.storage_object_name=o.name);
ROLLBACK;
```

## Browser acceptance (only after postflight PASS)
Use protected preview and existing authorized A/B sessions; do not read or transfer tokens. Create disposable QA photos on a new or explicitly disposable staging profile only. Owner A: upload unique valid file, verify registration and preview after reload; replace same category, confirm old file archived and new file published. On old disposable archived photo only, use the existing permanent-delete UI, confirm disappearance in both UI and Storage API; another disposable control and currently published photo must remain. Retrying deletion must not show false success. Test B as analyst cannot register/archive/delete, then owner A revokes B's designated existing synthetic membership only if coordinated under prior owner permission 97102cf9. Verify B's existing signed session is denied after revoke. No direct table DML or SQL deletion of storage.objects; no existing photographs deleted. Record exact build and origin, RPC and HTTP outcomes without credentials, before/after QA-only counts, and any failed steps. Prior synthetic PG17 and simulated-role PASS not substituted for browser evidence.

Stop if authenticated session unavailable, wrong origin, non-QA data, unexpected access, or postflight mismatch. Keep production and publication flag untouched. If rollback authorized, use exact atomic reverse; original registration failure returns while 48 remains installed. Do not claim working fallback.
