BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $preflight$ BEGIN
 IF pg_get_functiondef(to_regprocedure('public.get_my_specialist_publication_v1(uuid)')) IS DISTINCT FROM $baseline$CREATE OR REPLACE FUNCTION public.get_my_specialist_publication_v1(p_specialist_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Specialist unavailable'; END IF;
 SELECT jsonb_build_object('version',p.version,'state',coalesce(s.state,'unpublished'),'public_enabled',coalesce((SELECT enabled FROM public.specialist_public_control WHERE singleton),false),'preview',jsonb_build_object('display_name',p.display_name,'profession',p.profession,'specialization',p.specialization,'city',p.city,'description',p.description))
 INTO result FROM public.specialist_profiles p LEFT JOIN public.specialist_publication_state s ON s.specialist_id=p.id
 WHERE p.id=p_specialist_id AND p.owner_user_id=auth.uid() AND p.profile_status='draft';
 IF result IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Specialist unavailable'; END IF;
 RETURN result;
END $function$
$baseline$ THEN RAISE EXCEPTION 'Staging function drift: get_my_specialist_publication_v1'; END IF;
 IF pg_get_functiondef(to_regprocedure('public.get_public_specialist_v1(text)')) IS DISTINCT FROM $baseline$CREATE OR REPLACE FUNCTION public.get_public_specialist_v1(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) THEN RETURN NULL; END IF;
 IF p_slug IS NULL OR p_slug<>pg_catalog.lower(pg_catalog.btrim(p_slug)) OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$' OR position('--' IN p_slug)>0 THEN RETURN NULL; END IF;
 IF NOT coalesce((SELECT enabled FROM public.specialist_public_control WHERE singleton),false) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('slug',r.slug,'display_name',r.display_name,'profession',r.profession,'specialization',r.specialization,'city',r.city,'description',r.description,'items',coalesce(d.items,'[]'))
 INTO result FROM public.specialist_public_revisions r
 LEFT JOIN public.specialist_revision_details_v1 d USING(specialist_id,revision_id)
 JOIN public.specialist_publication_state s ON s.specialist_id=r.specialist_id AND s.published_revision_id=r.revision_id AND s.state='published'
 JOIN public.specialist_profiles p ON p.id=s.specialist_id AND p.profile_status='draft' AND p.slug=r.slug
 WHERE r.slug=p_slug AND EXISTS(SELECT FROM public.profile_slug_registry g WHERE g.slug=r.slug AND g.profile_kind='specialist' AND g.profile_id=p.id);
 RETURN result;
END $function$
$baseline$ THEN RAISE EXCEPTION 'Staging function drift: get_public_specialist_v1'; END IF;
END $preflight$;
ALTER TABLE public.specialist_publication_state ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.get_my_specialist_publication_v1(p_specialist_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Specialist unavailable'; END IF;
 SELECT jsonb_build_object('version',p.version,'is_active',coalesce(s.is_active,true),'state',coalesce(s.state,'unpublished'),'public_enabled',coalesce((SELECT enabled FROM public.specialist_public_control WHERE singleton),false),'preview',jsonb_build_object('display_name',p.display_name,'profession',p.profession,'specialization',p.specialization,'city',p.city,'description',p.description))
 INTO result FROM public.specialist_profiles p LEFT JOIN public.specialist_publication_state s ON s.specialist_id=p.id
 WHERE p.id=p_specialist_id AND p.owner_user_id=auth.uid() AND p.profile_status='draft';
 IF result IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Specialist unavailable'; END IF;
 RETURN result;
END $function$;
CREATE OR REPLACE FUNCTION public.get_public_specialist_v1(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) THEN RETURN NULL; END IF;
 IF p_slug IS NULL OR p_slug<>pg_catalog.lower(pg_catalog.btrim(p_slug)) OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$' OR position('--' IN p_slug)>0 THEN RETURN NULL; END IF;
 IF NOT coalesce((SELECT enabled FROM public.specialist_public_control WHERE singleton),false) THEN RETURN NULL; END IF;
 SELECT CASE WHEN NOT s.is_active THEN jsonb_build_object('slug',r.slug,'is_active',false) ELSE jsonb_build_object('slug',r.slug,'display_name',r.display_name,'profession',r.profession,'specialization',r.specialization,'city',r.city,'description',r.description,'items',coalesce(d.items,'[]')) END
 INTO result FROM public.specialist_public_revisions r
 LEFT JOIN public.specialist_revision_details_v1 d USING(specialist_id,revision_id)
 JOIN public.specialist_publication_state s ON s.specialist_id=r.specialist_id AND s.published_revision_id=r.revision_id AND s.state='published'
 JOIN public.specialist_profiles p ON p.id=s.specialist_id AND p.profile_status='draft' AND p.slug=r.slug
 WHERE r.slug=p_slug AND EXISTS(SELECT FROM public.profile_slug_registry g WHERE g.slug=r.slug AND g.profile_kind='specialist' AND g.profile_id=p.id);
 RETURN result;
END $function$;
CREATE FUNCTION public.set_my_specialist_activity_v1(p_specialist_id uuid,p_is_active boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc$
DECLARE changed_id uuid;
BEGIN
 IF auth.uid() IS NULL OR p_is_active IS NULL THEN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Specialist unavailable';
 END IF;
 PERFORM 1 FROM public.specialist_profiles
 WHERE id=p_specialist_id AND owner_user_id=auth.uid() AND profile_status='draft'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Specialist unavailable'; END IF;
 UPDATE public.specialist_publication_state
 SET is_active=p_is_active WHERE specialist_id=p_specialist_id AND state='published'
 RETURNING specialist_id INTO changed_id;
 IF changed_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Published specialist unavailable'; END IF;
 RETURN jsonb_build_object('specialist_id',changed_id,'is_active',p_is_active);
END $rpc$;
REVOKE ALL ON FUNCTION public.set_my_specialist_activity_v1(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_my_specialist_activity_v1(uuid,boolean) TO authenticated;
COMMIT;
