# Staging publication recovery — review only

Scope: salmcnhexlftrgtiryyo; owner-only manual dispatch after independent approval. No production, automatic retry, flag or bootstrap changes under this document.

Record exact workflow SHA, attempt UUID, run UUID (if known), revision and index digest, sanitized run URL. On timeout or ambiguous register response, STOP. Read only the exact attempt and associated integrity/receipt records via authorized staging operator; if run UUID unknown, resolve it from that attempt, not another queued job. Compare attempt/run/revision/manifest identity. If integrity exists and matches, do not register or prepare again; proceed only under separate public delivery gate. If still leased, wait for existing lease expiry/recovery; never force fail, reset lease, or claim a different attempt. If no integrity and lease expired, coordinator must verify existing recovery state and authorize retry of exact attempt. Mismatch or uncertain state: STOP and escalate.

On ambiguous confirm response, inspect exact receipt and route in staging before any repeat. Matching receipt plus independent HTTPS digest evidence means no repeat is needed; absent receipt requires checking exact bootstrap validity and independent approval before repeating same confirmation. Expired bootstrap or mismatched receipt: STOP, no broad cleanup or flag change. Follow canonical BOOTSTRAP-50-RUNBOOK.md for separately approved bootstrap operations.

Upload 400/409 is not success by itself: mandatory authenticated readback SHA256 must match every artifact. Any mismatch stops registration. Never delete existing objects or expose secrets in diagnostics.

CI 46317815706 at ba7f396ea24f0d2c561a2f5dfda6670349e5d292: success; logs confirm renderer subprocess excludes synthetic staging key, source path encoding and distinct integrity/public outcomes. Mock transport only, not hosted E2E.
