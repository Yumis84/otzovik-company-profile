# Atomic company-media registration candidate + reversal — review only

Pinned tested components: f7776aee static RPC, 7292f2cd index supplement, e3a03587 PG17 evidence. This package combines both changes into one transaction so the invoker-to-definer change cannot commit without the uniqueness invariant. No staging application authorized here. Deliberately ROLLBACK in both blocks. Final execution must use a separately approved exact migration pair and recorded postconditions. No broad grants, new service, or production changes.

Actual staging catalog readback: company_media company_id UUID NOT NULL, media_type/status TEXT NOT NULL, unique company_id/storage_object_name, kind and status check constraints, FK company_id ON DELETE CASCADE, zero duplicate published kind groups, new index absent. Existing data is preserved; if any drift, duplicate, or lock timeout, stop. Exact index check below uses catalog columns, btree, predicate, owner and ready/valid status. Rollback restores the original broken invoker contract (48 still installed); it is not a working fallback. The integrated transaction ordering and new guard require a focused regression and independent review.

## Atomic forward rehearsal
```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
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

CREATE OR REPLACE FUNCTION public.register_my_company_media(p_company_id uuid, p_storage_object_name text, p_media_type text, p_alt_text text DEFAULT NULL::text, p_caption text DEFAULT NULL::text, p_sort_order integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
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
ROLLBACK;
```

## Atomic reverse rehearsal
```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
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

CREATE OR REPLACE FUNCTION public.register_my_company_media(p_company_id uuid, p_storage_object_name text, p_media_type text, p_alt_text text DEFAULT NULL::text, p_caption text DEFAULT NULL::text, p_sort_order integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
ALTER FUNCTION public.register_my_company_media(uuid,text,text,text,text,integer) SECURITY INVOKER;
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


DROP INDEX public.company_media_one_published_kind_idx;
DO $absent$ BEGIN IF to_regclass('public.company_media_one_published_kind_idx') IS NOT NULL THEN RAISE EXCEPTION 'Index rollback failed'; END IF; END $absent$;
ROLLBACK;
```

After approved installation verify exact routine body, owner, search_path, ACL, no authenticated direct writes, exact valid partial index, unchanged existing media rows and real signed staging owner/admin upload/replace. Test only disposable QA photos. Retain separate P1 gates for concurrent revoke/purge, and browser/Storage E2E. This candidate does not address orphan cleanup P2 or migration 50.
