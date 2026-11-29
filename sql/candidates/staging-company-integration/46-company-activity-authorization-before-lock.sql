SET LOCAL lock_timeout='3s';
-- Staging-only correction to step 43. Roll back by restoring its exact
-- original CREATE OR REPLACE FUNCTION body, preserving the same grants.
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc
     WHERE oid='public.set_my_company_activity_v1(uuid,boolean)'::regprocedure)
    IS DISTINCT FROM 'b746f90270618b47a1c084c04896a742'
 THEN RAISE EXCEPTION 'Unexpected company activity function'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION public.set_my_company_activity_v1(p_company_id uuid,p_is_active boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $activity$
DECLARE v_slug text; v_state text;
BEGIN
 IF auth.uid() IS NULL OR p_is_active IS NULL THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
 -- Check membership before taking a company row lock. Recheck under the
 -- existing company → membership lock order before changing activity.
 IF NOT EXISTS (
  SELECT FROM public.company_memberships m WHERE m.company_id=p_company_id
  AND m.user_id=auth.uid() AND m.role='owner' AND m.verification_status='verified'
 ) THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
 SELECT c.slug INTO v_slug FROM public.companies c
 WHERE c.id=p_company_id AND c.status='active' AND c.profile_status='ready' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.company_memberships m WHERE m.company_id=p_company_id AND m.user_id=auth.uid()
 AND m.role='owner' AND m.verification_status='verified' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS (
 SELECT FROM private.public_delivery_routes r JOIN private.public_delivery_receipts v USING(slug,profile_id)
 JOIN public.company_profile_publications p ON p.company_id=r.profile_id AND p.slug=r.slug AND p.artifact_revision=v.artifact_revision
 WHERE r.slug=v_slug AND r.profile_id=p_company_id AND r.kind='company' AND p.status='published'
 ) THEN RAISE EXCEPTION 'Verified publication unavailable' USING ERRCODE='P0002'; END IF;
 UPDATE public.company_profile_public_access SET state=CASE WHEN p_is_active THEN 'active' ELSE 'inactive' END
 WHERE company_id=p_company_id AND state IN ('active','inactive') RETURNING state INTO v_state;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company activity unavailable' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('company_id',p_company_id,'slug',v_slug,'is_active',v_state='active');
END $activity$;
REVOKE ALL ON FUNCTION public.set_my_company_activity_v1(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_my_company_activity_v1(uuid,boolean) TO authenticated;
