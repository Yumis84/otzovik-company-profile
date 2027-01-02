# Specialist video service implementation plan

**Goal:** specialist cabinet and profile integration of the proven WebRTC pilot, with published-profile and owner authorization gates.
**Architecture:** separate service module, existing Supabase auth/publication RPCs, ephemeral call signalling proof; persistent config and deployment only after staging schema parity and separate approval.
**Tech Stack:** ES modules, existing specialist cabinet CSS/navigation, native WebRTC.
**Spec:** SPEC.md.

1. Write tests for owner auth, published profile resolver, disable, stale revision, lease expiry, cross-owner and guest-token isolation; then implement authority boundary around existing PilotStore. Run node --test.
2. Add separate cabinet «Сервисы» entry; wire only same-origin API, check session fence and release all media on invalidation. Existing paid services and contacts unchanged. Provide a guest widget adapter with explicit click, no default camera permissions. Verify integration contract and static checks.
3. Before any deployment: review actual staging/production publication contract mismatch, persistent settings/statistics storage and atomic concurrent claim across instances; protected allowlisted profile status endpoint; per-IP/visitor abuse limits; secure TURN credentials and tests on two network paths. No public call path until these are proven. Owner must explicitly approve any staging DDL, deploy, repository write or production publication.
