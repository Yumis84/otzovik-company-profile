-- REVIEW ONLY. Read-only body comparison against source 30/47, not full catalog fingerprint.
BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
DO $guard$ BEGIN
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.company_publish_worker_register(uuid,uuid,jsonb,text)')) IS DISTINCT FROM $expected$
DECLARE c uuid;
BEGIN
 IF NOT coalesce((SELECT enabled FROM private.compatibility_flags_v1 WHERE key='staging_company_profile_delivery_ready'),false) THEN RAISE EXCEPTION 'staging delivery not enabled'; END IF;
 SELECT company_id INTO c FROM private.company_publish_attempt_candidate WHERE id=p_attempt AND run_id=p_run AND state='building' FOR UPDATE;
 IF c IS NULL THEN RAISE EXCEPTION 'unknown worker attempt'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_manifest) m WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='company-publication-artifacts-staging' AND o.name=c::text||'/'||p_digest||'/'||m.key)) THEN RAISE EXCEPTION 'artifact objects missing'; END IF;
 INSERT INTO private.company_publish_artifact_candidate(attempt_id,run_id,digest,manifest) VALUES(p_attempt,p_run,p_digest,p_manifest);
 IF NOT private.transition_publish_candidate(p_attempt,p_run,'published',p_digest) THEN RAISE EXCEPTION 'artifact finalization denied'; END IF;
 RETURN true;
END $expected$ THEN RAISE EXCEPTION 'unexpected company_publish_worker_register definition'; END IF;
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.resolve_company_public_asset(text,text)')) IS DISTINCT FROM $expected$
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
$expected$ THEN RAISE EXCEPTION 'unexpected company_publish_worker_confirm_delivery definition'; END IF;
END $guard$;
DO $catalog$
DECLARE f regprocedure;
BEGIN
 IF to_regclass('private.company_publication_integrity') IS NOT NULL
 OR to_regclass('private.company_publication_bootstrap') IS NOT NULL
 OR to_regprocedure('public.company_publish_worker_claim_one(uuid,uuid)') IS NOT NULL THEN
 RAISE EXCEPTION 'migration 50 objects already exist'; END IF;
 FOREACH f IN ARRAY ARRAY['public.company_publish_worker_register(uuid,uuid,jsonb,text)'::regprocedure,'public.resolve_company_public_asset(text,text)'::regprocedure,'public.company_publish_worker_confirm_delivery(uuid,uuid,text,text)'::regprocedure] LOOP
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN
 RAISE EXCEPTION 'unexpected security metadata: %',f; END IF;
 END LOOP;
 IF to_regclass('private.public_delivery_routes') IS NULL OR to_regclass('private.public_delivery_receipts') IS NULL THEN RAISE EXCEPTION 'delivery tables absent'; END IF;
END $catalog$;
DO $catalog$
DECLARE f regprocedure;
BEGIN
 IF to_regclass('private.company_publication_integrity') IS NOT NULL
 OR to_regclass('private.company_publication_bootstrap') IS NOT NULL
 OR to_regprocedure('public.company_publish_worker_claim_one(uuid,uuid)') IS NOT NULL THEN
 RAISE EXCEPTION 'migration 50 objects already exist'; END IF;
 FOREACH f IN ARRAY ARRAY['public.company_publish_worker_register(uuid,uuid,jsonb,text)'::regprocedure,'public.resolve_company_public_asset(text,text)'::regprocedure,'public.company_publish_worker_confirm_delivery(uuid,uuid,text,text)'::regprocedure] LOOP
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN
 RAISE EXCEPTION 'unexpected security metadata: %',f; END IF;
 END LOOP;
 IF to_regclass('private.public_delivery_routes') IS NULL OR to_regclass('private.public_delivery_receipts') IS NULL THEN RAISE EXCEPTION 'delivery tables absent'; END IF;
END $catalog$;
ROLLBACK;
