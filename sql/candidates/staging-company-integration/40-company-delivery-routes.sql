BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE private.public_delivery_routes (
 slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$' AND position('--' IN slug)=0),
 kind text NOT NULL CHECK (kind='company'),
 profile_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE RESTRICT,
 UNIQUE (slug,profile_id)
);
CREATE TABLE private.public_delivery_receipts (
 slug text PRIMARY KEY,
 profile_id uuid NOT NULL,
 artifact_revision text NOT NULL CHECK (artifact_revision ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz NOT NULL,
 FOREIGN KEY (slug,profile_id) REFERENCES private.public_delivery_routes(slug,profile_id) ON DELETE RESTRICT
);
ALTER TABLE private.public_delivery_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.public_delivery_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.public_delivery_routes,private.public_delivery_receipts FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
