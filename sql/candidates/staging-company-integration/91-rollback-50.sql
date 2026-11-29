-- REVIEW ONLY. Owner approval required. Restores 30/47 definitions; keep delivery OFF.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $guard$ BEGIN
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.company_publish_worker_register(uuid,uuid,jsonb,text)')) IS DISTINCT FROM $expected$
DECLARE c uuid;
BEGIN
 SELECT company_id INTO c FROM private.company_publish_attempt_candidate WHERE id=p_attempt AND run_id=p_run AND state='building' FOR UPDATE;
 IF c IS NULL THEN RAISE EXCEPTION 'unknown worker attempt'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_manifest) m WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='company-publication-artifacts-staging' AND o.name=c::text||'/'||p_digest||'/'||m.key)) THEN RAISE EXCEPTION 'artifact objects missing'; END IF;
 INSERT INTO private.company_publish_artifact_candidate(attempt_id,run_id,digest,manifest) VALUES(p_attempt,p_run,p_digest,p_manifest);
 IF NOT private.transition_publish_candidate(p_attempt,p_run,'published',p_digest) THEN RAISE EXCEPTION 'artifact finalization denied'; END IF;
 INSERT INTO private.company_publication_integrity(attempt_id,artifact_revision)
 VALUES(p_attempt,p_digest);
 RETURN true;
END $expected$ THEN RAISE EXCEPTION 'unexpected company_publish_worker_register definition'; END IF;
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.resolve_company_public_asset(text,text)')) IS DISTINCT FROM $expected$
DECLARE d jsonb; object_name text; mime text;
BEGIN
 IF NOT coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false) THEN RETURN NULL; END IF;
 IF p_asset IS NULL OR p_asset!~'^(index\.html|profile\.(css|json|md)|llms\.txt|media/[A-Za-z0-9_-]+\.(png|jpg|jpeg|webp))$' THEN RETURN NULL; END IF;
 d:=private.resolve_company_artifact_candidate(p_slug);
 IF d IS NULL OR d->'manifest'->>p_asset IS NULL THEN RETURN NULL; END IF;
 IF NOT EXISTS (
   SELECT FROM public.company_profile_publications p
   JOIN private.company_publication_integrity i ON i.attempt_id=p.attempt_id AND i.artifact_revision=p.artifact_revision
   WHERE p.company_id=(d->>'company_id')::uuid AND p.slug=p_slug AND p.status='published'
     AND p.artifact_revision=d->>'revision'
     AND (
       EXISTS (SELECT FROM private.public_delivery_receipts r
         JOIN private.public_delivery_routes t ON t.slug=r.slug AND t.profile_id=r.profile_id AND t.kind='company'
         WHERE r.slug=p.slug AND r.profile_id=p.company_id AND r.artifact_revision=p.artifact_revision)
       OR EXISTS (SELECT FROM private.company_publication_bootstrap b
         JOIN private.company_publish_attempt_candidate a ON a.id=b.attempt_id AND a.run_id=b.run_id
         WHERE b.attempt_id=p.attempt_id AND b.artifact_revision=p.artifact_revision
           AND a.state='published' AND a.artifact_revision=b.artifact_revision
           AND b.expires_at>statement_timestamp() AND b.expires_at<=statement_timestamp()+interval '5 minutes'
           AND p_asset='index.html')
     )
 ) THEN RETURN NULL; END IF;
 object_name:=(d->>'company_id')||'/'||(d->>'revision')||'/'||p_asset;
 IF NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='company-publication-artifacts-staging' AND o.name=object_name) THEN RETURN NULL; END IF;
 mime:=CASE WHEN p_asset LIKE '%.html' THEN 'text/html; charset=utf-8' WHEN p_asset LIKE '%.css' THEN 'text/css; charset=utf-8' WHEN p_asset LIKE '%.json' THEN 'application/json; charset=utf-8' WHEN p_asset LIKE '%.png' THEN 'image/png' WHEN p_asset LIKE '%.jpg' OR p_asset LIKE '%.jpeg' THEN 'image/jpeg' WHEN p_asset LIKE '%.webp' THEN 'image/webp' ELSE 'text/plain; charset=utf-8' END;
 RETURN jsonb_build_object('bucket','company-publication-artifacts-staging','object_name',object_name,'sha256',d->'manifest'->>p_asset,'content_type',mime,'company_id',d->>'company_id','revision',d->>'revision');
END $expected$ THEN RAISE EXCEPTION 'unexpected resolve_company_public_asset definition'; END IF;
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.company_publish_worker_confirm_delivery(uuid,uuid,text,text)')) IS DISTINCT FROM $expected$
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
  IF NOT EXISTS (SELECT FROM private.company_publication_integrity i
                 WHERE i.attempt_id=p_attempt AND i.artifact_revision=p_digest) THEN
    RETURN false;
  END IF;
  -- Serialize bootstrap consumption and permit only exact receipt replay.
  PERFORM 1 FROM private.company_publication_bootstrap b
    WHERE b.attempt_id=p_attempt AND b.run_id=p_run AND b.artifact_revision=p_digest
      AND b.expires_at>clock_timestamp() AND b.expires_at<=clock_timestamp()+interval '5 minutes'
    FOR UPDATE;
  IF NOT FOUND AND NOT EXISTS (
    SELECT FROM private.public_delivery_receipts r
    JOIN private.public_delivery_routes t ON t.slug=r.slug AND t.profile_id=r.profile_id AND t.kind='company'
    WHERE r.slug=job.slug AND r.profile_id=job.company_id AND r.artifact_revision=p_digest
  ) THEN RETURN false; END IF;
  resolved := public.resolve_company_public_asset(job.slug,'index.html');
  IF resolved->>'company_id' IS DISTINCT FROM job.company_id::text
     OR resolved->>'revision' IS DISTINCT FROM p_digest
     OR p_index_sha256 IS NULL
     OR resolved->>'sha256' IS DISTINCT FROM p_index_sha256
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
  DELETE FROM private.company_publication_bootstrap WHERE attempt_id=p_attempt AND run_id=p_run AND artifact_revision=p_digest;
  RETURN true;
END
$expected$ THEN RAISE EXCEPTION 'unexpected company_publish_worker_confirm_delivery definition'; END IF;
END $guard$;
DO $$ BEGIN IF EXISTS(SELECT FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready' AND enabled) THEN RAISE EXCEPTION 'disable delivery separately first'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.company_publish_worker_register(p_attempt uuid,p_run uuid,p_manifest jsonb,p_digest text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $register$
DECLARE c uuid;
BEGIN
 IF NOT coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false) THEN RAISE EXCEPTION 'staging delivery not enabled'; END IF;
 SELECT company_id INTO c FROM private.company_publish_attempt_candidate WHERE id=p_attempt AND run_id=p_run AND state='building' FOR UPDATE;
 IF c IS NULL THEN RAISE EXCEPTION 'unknown worker attempt'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_manifest) m WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='company-publication-artifacts-staging' AND o.name=c::text||'/'||p_digest||'/'||m.key)) THEN RAISE EXCEPTION 'artifact objects missing'; END IF;
 INSERT INTO private.company_publish_artifact_candidate(attempt_id,run_id,digest,manifest) VALUES(p_attempt,p_run,p_digest,p_manifest);
 IF NOT private.transition_publish_candidate(p_attempt,p_run,'published',p_digest) THEN RAISE EXCEPTION 'artifact finalization denied'; END IF;
 RETURN true;
END $register$;
CREATE OR REPLACE FUNCTION public.resolve_company_public_asset(p_slug text,p_asset text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $asset$
DECLARE d jsonb; object_name text; mime text;
BEGIN
 IF NOT coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false) THEN RETURN NULL; END IF;
 IF p_asset IS NULL OR p_asset!~'^(index\.html|profile\.(css|json|md)|llms\.txt|media/[A-Za-z0-9_-]+\.(png|jpg|jpeg|webp))$' THEN RETURN NULL; END IF;
 d:=private.resolve_company_artifact_candidate(p_slug);
 IF d IS NULL OR d->'manifest'->>p_asset IS NULL THEN RETURN NULL; END IF;
 object_name:=(d->>'company_id')||'/'||(d->>'revision')||'/'||p_asset;
 IF NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='company-publication-artifacts-staging' AND o.name=object_name) THEN RETURN NULL; END IF;
 mime:=CASE WHEN p_asset LIKE '%.html' THEN 'text/html; charset=utf-8' WHEN p_asset LIKE '%.css' THEN 'text/css; charset=utf-8' WHEN p_asset LIKE '%.json' THEN 'application/json; charset=utf-8' WHEN p_asset LIKE '%.png' THEN 'image/png' WHEN p_asset LIKE '%.jpg' OR p_asset LIKE '%.jpeg' THEN 'image/jpeg' WHEN p_asset LIKE '%.webp' THEN 'image/webp' ELSE 'text/plain; charset=utf-8' END;
 RETURN jsonb_build_object('bucket','company-publication-artifacts-staging','object_name',object_name,'sha256',d->'manifest'->>p_asset,'content_type',mime,'company_id',d->>'company_id','revision',d->>'revision');
END $asset$;
CREATE OR REPLACE FUNCTION public.company_publish_worker_confirm_delivery(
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
DROP FUNCTION public.company_publish_worker_claim_one(uuid,uuid);
DROP TABLE private.company_publication_bootstrap;
DROP TABLE private.company_publication_integrity;
COMMIT;
