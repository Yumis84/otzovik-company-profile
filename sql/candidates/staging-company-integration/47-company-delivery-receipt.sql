-- Staging only. The existing worker calls this after unauthenticated HTTPS
-- verification. SQL verifies provenance, not the HTTP request itself.
CREATE FUNCTION public.company_publish_worker_confirm_delivery(
  p_attempt uuid, p_run uuid, p_digest text, p_index_sha256 text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $receipt$
DECLARE
  job private.company_publish_attempt_candidate%ROWTYPE;
  resolved jsonb;
BEGIN
  IF NOT coalesce((SELECT enabled FROM private.compatibility_flags_v1
                   WHERE key='staging_company_profile_delivery_ready'),false) THEN
    RETURN false;
  END IF;
  SELECT a.* INTO job FROM private.company_publish_attempt_candidate a
  JOIN public.company_profile_publications p ON p.attempt_id=a.id
    AND p.company_id=a.company_id AND p.slug=a.slug AND p.status='published'
    AND p.artifact_revision=a.artifact_revision
  WHERE a.id=p_attempt AND a.run_id=p_run AND a.state='published'
    AND a.artifact_revision=p_digest
  FOR SHARE OF a,p;
  IF NOT FOUND THEN RETURN false; END IF;
  resolved := private.resolve_company_artifact_candidate(job.slug);
  IF resolved->>'company_id' IS DISTINCT FROM job.company_id::text
     OR resolved->>'revision' IS DISTINCT FROM p_digest
     OR p_index_sha256 IS NULL
     OR resolved->'manifest'->>'index.html' IS DISTINCT FROM p_index_sha256
     OR NOT EXISTS (SELECT FROM public.profile_slug_registry g
                    WHERE g.slug=job.slug AND g.profile_kind='company' AND g.profile_id=job.company_id) THEN
    RETURN false;
  END IF;
  INSERT INTO private.public_delivery_routes(slug,kind,profile_id)
  VALUES(job.slug,'company',job.company_id) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT FROM private.public_delivery_routes r
                 WHERE r.slug=job.slug AND r.kind='company' AND r.profile_id=job.company_id) THEN
    RETURN false;
  END IF;
  INSERT INTO private.public_delivery_receipts(slug,profile_id,artifact_revision,verified_at)
  VALUES(job.slug,job.company_id,p_digest,clock_timestamp())
  ON CONFLICT (slug) DO UPDATE SET artifact_revision=EXCLUDED.artifact_revision,
    verified_at=EXCLUDED.verified_at
  WHERE private.public_delivery_receipts.artifact_revision IS DISTINCT FROM EXCLUDED.artifact_revision;
  RETURN true;
END
$receipt$;
REVOKE ALL ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) TO service_role;
