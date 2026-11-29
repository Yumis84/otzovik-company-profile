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
-- Staging candidate. Integrity attests the worker's authenticated Storage
-- byte verification. Public HTTPS evidence remains an independent receipt.
SET LOCAL lock_timeout = '3s';
CREATE TABLE private.company_publication_integrity (
 attempt_id uuid PRIMARY KEY REFERENCES private.company_publish_attempt_candidate(id) ON DELETE CASCADE,
 artifact_revision text NOT NULL CHECK (artifact_revision ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.company_publication_integrity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.company_publication_integrity FROM PUBLIC, anon, authenticated, service_role;

-- Single, short-lived operator-authorized bootstrap. Empty by default.
-- No grants to API roles; only the database operator may provision it.
CREATE TABLE private.company_publication_bootstrap (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 attempt_id uuid NOT NULL REFERENCES private.company_publish_attempt_candidate(id) ON DELETE CASCADE,
 run_id uuid NOT NULL,
 artifact_revision text NOT NULL CHECK (artifact_revision ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL
);
ALTER TABLE private.company_publication_bootstrap ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.company_publication_bootstrap FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.company_publish_worker_claim_one(p_attempt uuid,p_run uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $claim$
DECLARE result jsonb;
BEGIN
 IF p_attempt IS NULL OR p_run IS NULL THEN RETURN NULL; END IF;
 UPDATE private.company_publish_attempt_candidate
 SET state='building',run_id=p_run,lease_until=clock_timestamp()+interval '5 minutes'
 WHERE id=p_attempt AND state='queued'
 RETURNING jsonb_build_object('id',id,'company_id',company_id,'slug',slug,'snapshot',snapshot,'run_id',run_id) INTO result;
 RETURN result;
END $claim$;
REVOKE ALL ON FUNCTION public.company_publish_worker_claim_one(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_publish_worker_claim_one(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.company_publish_worker_register(p_attempt uuid,p_run uuid,p_manifest jsonb,p_digest text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $register$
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
END $register$;
CREATE OR REPLACE FUNCTION public.resolve_company_public_asset(p_slug text,p_asset text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $asset$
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
$receipt$;
REVOKE ALL ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.company_publish_worker_confirm_delivery(uuid,uuid,text,text) TO service_role;

INSERT INTO private.compatibility_flags_v1 VALUES('staging_company_profile_delivery_ready',false);
INSERT INTO private.company_publish_attempt_candidate(id,company_id,slug,run_id,state,artifact_revision)
SELECT ('00000000-0000-0000-0000-00000000000'||n)::uuid,('10000000-0000-0000-0000-00000000000'||n)::uuid,'qa-p2-13-'||n,('20000000-0000-0000-0000-00000000000'||n)::uuid,'published',repeat('c',64) FROM generate_series(1,2) n;
INSERT INTO public.company_profile_publications SELECT id,company_id,slug,'published',artifact_revision FROM private.company_publish_attempt_candidate;
INSERT INTO public.profile_slug_registry SELECT slug,'company',company_id FROM private.company_publish_attempt_candidate;
INSERT INTO storage.objects SELECT 'company-publication-artifacts-staging',company_id||'/'||artifact_revision||'/'||asset FROM private.company_publish_attempt_candidate CROSS JOIN (VALUES('index.html'),('profile.css')) v(asset);
DO $$ DECLARE a private.company_publish_attempt_candidate%ROWTYPE; b private.company_publish_attempt_candidate%ROWTYPE; BEGIN
 SELECT * INTO a FROM private.company_publish_attempt_candidate WHERE slug='qa-p2-13-1';
 SELECT * INTO b FROM private.company_publish_attempt_candidate WHERE slug='qa-p2-13-2';
 IF public.resolve_company_public_asset(a.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'flag off'; END IF;
 UPDATE private.compatibility_flags_v1 SET enabled=true;
 IF public.resolve_company_public_asset(a.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'no integrity'; END IF;
 INSERT INTO private.company_publication_integrity(attempt_id,artifact_revision) VALUES(a.id,a.artifact_revision),(b.id,b.artifact_revision);
 IF public.resolve_company_public_asset(a.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'no receipt'; END IF;
 INSERT INTO private.company_publication_bootstrap(attempt_id,run_id,artifact_revision,expires_at) VALUES(a.id,a.run_id,a.artifact_revision,clock_timestamp()+interval '2 minutes');
 IF public.resolve_company_public_asset(a.slug,'index.html') IS NULL THEN RAISE EXCEPTION 'bootstrap denied'; END IF;
 IF public.resolve_company_public_asset(b.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'other profile leaked'; END IF;
 IF public.resolve_company_public_asset(a.slug,'profile.css') IS NOT NULL THEN RAISE EXCEPTION 'other asset leaked'; END IF;
 IF public.company_publish_worker_confirm_delivery(a.id,b.run_id,a.artifact_revision,repeat('a',64)) IS DISTINCT FROM false THEN RAISE EXCEPTION 'wrong run'; END IF;
 IF public.company_publish_worker_confirm_delivery(a.id,a.run_id,a.artifact_revision,repeat('d',64)) IS DISTINCT FROM false THEN RAISE EXCEPTION 'wrong hash'; END IF;
 UPDATE private.company_publication_bootstrap SET expires_at=clock_timestamp()-interval '1 minute';
 -- statement_timestamp is fixed within DO, so expired time is deliberately earlier.
 IF public.resolve_company_public_asset(a.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'expired'; END IF;
 UPDATE private.company_publication_bootstrap SET expires_at=clock_timestamp()+interval '2 minutes';
 IF public.company_publish_worker_confirm_delivery(a.id,a.run_id,a.artifact_revision,repeat('a',64)) IS DISTINCT FROM true THEN RAISE EXCEPTION 'confirm failed'; END IF;
 IF EXISTS(SELECT FROM private.company_publication_bootstrap) THEN RAISE EXCEPTION 'not consumed'; END IF;
 IF public.resolve_company_public_asset(a.slug,'profile.css') IS NULL THEN RAISE EXCEPTION 'receipt denied'; END IF;
 IF public.resolve_company_public_asset(b.slug,'index.html') IS NOT NULL THEN RAISE EXCEPTION 'other profile leaked after receipt'; END IF;
 IF has_table_privilege('service_role','private.company_publication_bootstrap','INSERT') THEN RAISE EXCEPTION 'bootstrap ACL'; END IF;
END $$;
ROLLBACK;
