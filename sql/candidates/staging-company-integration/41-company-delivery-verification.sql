BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION private.verified_company_public_url(p_slug text,p_profile_id uuid,p_revision text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $verified$
 SELECT 'https://'||r.slug||'.xn--b1ajuq0c.com/'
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
COMMIT;
