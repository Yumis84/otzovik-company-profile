# Staging E2E acceptance — migration 50
Review plan only. Target salmcnhexlftrgtiryyo. No production, main, deploy or flag change without applicable decision. Coordinator must designate one executor and canonical HEAD before execution; duplicate follow-up commits exist, reconcile by readback.
## Sequence
1. Record approved HEAD, migration blob d2424e511ad3a7f8a87ca391697be529a6ce36ba, worker 110ea8d8149e83c979ec1912bfdea3183c51008d, exact installed Edge version, synthetic company/attempt and control company. Verify environment protection and secret presence without reading value. Stop if identity or scope differs.
2. Execute extended read-only preflight; record function owner/ACL and delivery table definitions, flag OFF, existing routes/receipts counts without personal data. Stop on mismatch. Rehearse rollback and ACL preservation in isolated staging copy, not hosted production.
3. Only after coordinator decision and audit conditions, apply exact migration 50 to staging with flag OFF. Verify new tables RLS and denied API grants, claim RPC service-only, original ACL preserved, no bootstrap rows.
4. After workflow authorization, prepare exact synthetic attempt. Record worker output attempt/run/slug/revision/index SHA256, manifest readback evidence, integrity row. Anonymous index and CSS must not return artifact while flag OFF. Stop on unexpected exposure.
5. Before separately authorized flag activation, inventory existing company receipts and integrity rows; ensure no unintended profile can satisfy gate. Enable flag only with accepted gate installed. Verify target and unreceipted control denied before bootstrap.
6. Execute reviewed singleton bootstrap template for exact approved synthetic identifiers, record expiry. Anonymous target index returns 200 and exact SHA256; target CSS and control index remain denied. Wrong run/hash and expired bootstrap must not create receipt. Use fresh reviewed bootstrap if expiry test consumes time; never overwrite live row.
7. Run confirm-public for exact tuple. Require successful independent HTTPS read and matching receipt/route, consumed bootstrap. Repeat same confirm to verify idempotence. Verify target CSS/JSON/media bytes against manifest, control still denied. No claims about independent receipt for assets other than index.
8. Check deactivation: stable direct URL HTTP 200 inactive shell, noindex, sitemap exclusion, data retained. Reactivate: same URL, active profile, sitemap inclusion only after valid receipt; if new revision required, repeat approved bootstrap flow. Verify sitemap contains no unreceipted or inactive profile.
9. Capture timestamps, HTTP status/hash, non-secret IDs, SQL assertions, workflow run IDs and screenshot evidence. Stop on any unexpected exposure, wrong identity, missing receipt, failed hash or destructive effect. Disable delivery under approved incident procedure; do not automatically drop integrity tables. Preserve evidence.
10. Send complete package to CRITIC for final re-review. No production GO inferred from staging PASS.
## Limitations
Prior CI 46238736928 passed synthetic SQL only; do not repeat unless relevant code changes. Real Storage policies, Edge, worker, rollback ACL and lifecycle remain unverified. Manual bootstrap per revision is staging-only operational limitation. Existing publication workflow remains disabled until authorized. No secrets in evidence.

## CRITIC P2-16/17 additions
- Flag ON, integrity present, no receipt/bootstrap: anonymous GET and HEAD for index.html and profile.css must return 404, no artifact bytes. Check control company and mismatched revision with approved synthetic fixtures only.
- Expired bootstrap remains singleton-blocking; verify rejected insert and exact expired-row cleanup under reviewed operator procedure.
- Rollback rehearsal requires an existing isolated staging copy; none identified in this plan, mark NOT RUN until available.
- Worker Storage readback uses service_role; separately test direct private bucket access with anon key, require denial.
- Synthetic company name containing literal script tags, quotes and ampersands must render as escaped text, no script execution or injected DOM attributes. Verify browser and HTML source. Inline CSP remains production hardening item, not a staging PASS by itself.
