# Staging cabinet visibility candidates

Target: `salmcnhexlftrgtiryyo`. This directory is outside automatic migrations.

- Company publication and reviews: retain Work №1 package `../staging-company-integration`. Step 10 requires the new canonical tables and private schema. Steps 20 and 30 integrate the queue and Storage delivery. Its rollback refuses populated new relations. The status and reviews SQL cannot be extracted as a standalone function against the current catalog.
- Company photos: `01` installs one owner/admin RPC. It archives the exact requested row and keeps both the row and Storage bytes. Rollback `91` drops the RPC with RESTRICT and preserves prior archive actions. Update the cabinet first: its current success handler immediately deletes Storage bytes. Confirm published metadata and delivery agree after archiving, including existing artifacts.
- Specialist activity: `02` checks both live getter definitions, adds the flag, extends the owner and public getters, and installs the owner-only setter. It preserves the publication revision and slug. The inactive public payload contains only slug and activity. Before activation, validate the public renderer, sitemap and photo resolver against that payload. `92` restores the exact getter bodies and removes the flag only if no profile is inactive.
- These are new candidates based on the staging catalog and the Work №1 contract. Validate actual owner/foreign paths and the rendering behavior before enabling. Keep production out of scope.
