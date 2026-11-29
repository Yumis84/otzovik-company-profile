-- ISOLATED EMPTY POSTGRES ONLY. Never run on hosted staging or production.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
DO $$ BEGIN
 IF to_regnamespace('private') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL THEN RAISE EXCEPTION 'not an empty isolated fixture database'; END IF;
END $$;
CREATE SCHEMA private;
CREATE SCHEMA storage;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE TABLE private.compatibility_flags_v1(key text PRIMARY KEY,enabled boolean);
CREATE TABLE private.company_publish_attempt_candidate(id uuid PRIMARY KEY,company_id uuid,slug text,snapshot jsonb,run_id uuid,state text,lease_until timestamptz,artifact_revision text);
CREATE TABLE private.company_publish_artifact_candidate(attempt_id uuid,run_id uuid,digest text,manifest jsonb);
CREATE TABLE public.company_profile_publications(attempt_id uuid,company_id uuid,slug text,status text,artifact_revision text);
CREATE TABLE public.profile_slug_registry(slug text,profile_kind text,profile_id uuid);
CREATE TABLE private.public_delivery_routes(slug text PRIMARY KEY,kind text,profile_id uuid);
CREATE TABLE private.public_delivery_receipts(slug text PRIMARY KEY,profile_id uuid,artifact_revision text,verified_at timestamptz);
CREATE TABLE storage.objects(bucket_id text,name text);
CREATE FUNCTION private.transition_publish_candidate(uuid,uuid,text,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION private.resolve_company_artifact_candidate(text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('company_id',company_id,'revision',artifact_revision,'manifest',jsonb_build_object('index.html',repeat('a',64),'profile.css',repeat('b',64))) FROM public.company_profile_publications WHERE slug=$1 AND status='published' $$;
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
REVOKE ALL ON FUNCTION public.company_publish_worker_register(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_publish_worker_register(uuid,uuid,jsonb,text) TO service_role;
REVOKE ALL ON FUNCTION public.resolve_company_public_asset(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.resolve_company_public_asset(text,text) TO service_role;
REVOKE ALL ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) TO service_role;
INSERT INTO private.compatibility_flags_v1 VALUES ('staging_company_profile_delivery_ready',false);
CREATE TEMP TABLE baseline AS SELECT oid,prosrc,proacl,proowner,proconfig,prosecdef FROM pg_proc WHERE oid IN ('public.company_publish_worker_register(uuid,uuid,jsonb,text)'::regprocedure,'public.resolve_company_public_asset(text,text)'::regprocedure,'public.company_publish_worker_confirm_delivery(uuid,uuid,text,text)'::regprocedure);
COMMIT;
\ir ../sql/candidates/staging-company-integration/50-company-publication-integrity-gate.sql
\ir ../sql/candidates/staging-company-integration/91-rollback-50.sql
DO $$ BEGIN
 IF EXISTS(SELECT * FROM baseline EXCEPT SELECT oid,prosrc,proacl,proowner,proconfig,prosecdef FROM pg_proc) THEN RAISE EXCEPTION 'baseline metadata mismatch'; END IF;
 IF to_regclass('private.company_publication_integrity') IS NOT NULL OR to_regclass('private.company_publication_bootstrap') IS NOT NULL OR to_regprocedure('public.company_publish_worker_claim_one(uuid,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'migration objects remain'; END IF;
 IF public.resolve_company_public_asset('synthetic','index.html') IS NOT NULL THEN RAISE EXCEPTION 'delivery flag off failed'; END IF;
END $$;
\echo PASS synthetic migration50 rollback and ACL restoration
