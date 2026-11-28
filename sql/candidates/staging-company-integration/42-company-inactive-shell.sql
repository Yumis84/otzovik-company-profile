BEGIN;
CREATE OR REPLACE FUNCTION public.get_public_company_profile_v2(p_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $public$
 SELECT coalesce(
  (SELECT d || jsonb_build_object('media',coalesce((SELECT jsonb_agg(m-'object_name') FROM jsonb_array_elements(d->'media') m),'[]'::jsonb))
   FROM (SELECT private.get_company_complete_candidate_v1(p_slug) d) v WHERE d IS NOT NULL),
  (SELECT jsonb_build_object('slug',c.slug,'activity','inactive')
   FROM private.public_delivery_routes route
   JOIN public.companies c ON c.id=route.profile_id AND c.slug=route.slug
   JOIN public.company_profile_public_access a ON a.company_id=c.id AND a.state='inactive'
   JOIN public.company_profile_publications p ON p.company_id=c.id AND p.slug=c.slug AND p.status='published'
   JOIN private.company_publish_attempt_candidate j ON j.id=p.attempt_id AND j.company_id=c.id AND j.slug=c.slug AND j.state='published' AND j.artifact_revision=p.artifact_revision
   JOIN private.company_publish_artifact_candidate f ON f.attempt_id=j.id AND f.run_id=j.run_id AND f.digest=j.artifact_revision
   WHERE route.kind='company' AND route.slug=p_slug AND c.status='active' AND c.profile_status='ready'
   AND coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false)
   AND EXISTS(SELECT 1 FROM public.company_memberships m WHERE m.company_id=c.id AND m.user_id=j.requested_by AND m.role='owner' AND m.verification_status='verified'))
 );
$public$;
COMMIT;
