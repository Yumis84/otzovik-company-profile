# Exact static SQL candidate — review only

Supersedes the dynamic prototype in 674f3209. Do not execute on hosted staging. Separate authorization required. The code preserves the existing exact grants rather than restoring table DML; the guard rejects any drift. PostgreSQL 17 fixture testing and independent review are outstanding. A unique partial index is not included: the proposed parent-row lock serializes the existing writer at READ COMMITTED; higher isolation/concurrent writer cases require tests and independent review before deciding on an additional constraint. No change to migration 50. Original installed body MD5 0d7ba2da8ae37c2485d253555432e233. Forward and rollback blocks deliberately end in ROLLBACK for review rehearsal, not installation.

## Forward rehearsal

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

ROLLBACK;
```

## Exact reversal rehearsal

Requires the candidate installed in a disposable fixture first. Restores original invoker body, not a repaired state: old registration failure returns while migration 48 remains in effect. Never enable broad table DML to compensate.

```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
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

ROLLBACK;
```
