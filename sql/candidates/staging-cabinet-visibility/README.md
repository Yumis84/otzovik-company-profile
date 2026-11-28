# Staging cabinet visibility candidates

Target: `salmcnhexlftrgtiryyo`. This directory is outside automatic migrations.

- Company publication and reviews: retain Work №1 package `../staging-company-integration`. Step 10 requires the new canonical tables and private schema. Steps 20 and 30 integrate the queue and Storage delivery. Its rollback refuses populated new relations. The status and reviews SQL cannot be extracted as a standalone function against the current catalog.
- Company photos: `01` installs `unpublish_my_company_media_v2` for verified owners/admins. It archives metadata and preserves Storage bytes. Preview builds that still delete Storage bytes call the old signature, which must remain absent. Rollback `91` drops only the new RPC and keeps existing archive actions.
- Specialist activity: `02` checks both live getter definitions, adds the flag, extends the owner and public getters, and installs the owner-only setter. It preserves the publication revision and slug. The inactive public payload contains only slug and activity. Before activation, validate the public renderer, sitemap and photo resolver against that payload. `92` restores the exact getter bodies and removes the flag only if no profile is inactive.
- These are new candidates based on the staging catalog and the Work №1 contract. Validate actual owner/foreign paths and the rendering behavior before enabling. Keep production out of scope.

## Company publication and reviews: staging sequence

1. Verify the locked package checksums and run `00-preflight-readonly.sql` against staging. Confirm the backup recovery point and the separate Storage copy and pause publisher writes during the schema transition.
2. Apply `10` and verify the company publication/review RPCs with staging fixtures before enabling cabinet write paths.
3. Apply `20` and verify queue and worker transitions with delivery disabled. Apply `30`, then verify artifact access and checksums before enabling delivery.
4. For rollback, pause publisher writes again. Use `90` only while its no-data guards pass. Once new rows or artifacts exist, retain them and reconcile the affected objects before rollback.
