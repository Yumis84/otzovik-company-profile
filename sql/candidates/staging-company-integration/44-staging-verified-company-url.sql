SET LOCAL lock_timeout='3s';
-- Apply only to staging salmcnhexlftrgtiryyo through its project-scoped migration API.
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc
     WHERE oid = 'private.verified_company_public_url(text,uuid,text)'::regprocedure)
    IS DISTINCT FROM '2a10329c0a7d810dbd0aad42be91f9c9'
 THEN RAISE EXCEPTION 'Unexpected verified company URL implementation'; END IF;
 IF to_regprocedure('public.resolve_company_public_asset(text,text)') IS NULL
 THEN RAISE EXCEPTION 'Staging artifact resolver missing'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION private.verified_company_public_url(p_slug text,p_profile_id uuid,p_revision text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $verified$
 SELECT 'https://salmcnhexlftrgtiryyo.supabase.co/functions/v1/company-public-profile/'||r.slug||'/'
 FROM private.public_delivery_routes r
 JOIN private.public_delivery_receipts v USING(slug,profile_id)
 JOIN public.profile_slug_registry g ON g.slug=r.slug AND g.profile_kind='company' AND g.profile_id=r.profile_id
 CROSS JOIN LATERAL (SELECT private.resolve_company_artifact_candidate(r.slug) AS artifact) a
 WHERE r.kind='company' AND r.slug=p_slug AND r.profile_id=p_profile_id
 AND v.artifact_revision=p_revision AND a.artifact->>'revision'=p_revision
 AND a.artifact->>'company_id'=p_profile_id::text
 AND coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false)
$verified$;
REVOKE ALL ON FUNCTION private.verified_company_public_url(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
