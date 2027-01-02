# Specialist-first video calls — isolated integration candidate

2027-01-02. Based on owner decision 12e62fc1 (specialists first) and successful live phone↔computer proof. No repository write, database schema mutation, or live deployment.

## What is included
- `specialist-navigation.patch`: one added navigation entry «Сервисы», base blob 8d9686f59afa35a5307a195ee112832862cab0da. Existing «Услуги», contacts and rating untouched. `account-specialist-ui.js` is the proposed result; apply diff only after verifying latest file.
- `account-specialist-integrations.html/.mjs`: new cabinet page, existing `context`/session fence, enable/disable, availability, incoming visual card and brief synthesized alert after an explicit gesture, statistics, accept/reject, camera/mute/hangup, media release on auth/page invalidation.
- `public-specialist-video.mjs`: mount the component in the existing published specialist renderer with its canonical profile result. Button stays hidden when public status fails or specialist is offline. No registration; one call-scoped guest token. No recording.
- `authority.mjs`, `pilot-store.mjs`, `http-handler.mjs`, `video-api.mjs`, `call-client.mjs`: shared connection, real owner/public RPC adapter, isolated ephemeral store, strict origin, session and authority checks, tested signalling/metadata. Deploy only after persistent storage and trusted routing are reviewed.
- `fixture-server.mjs`, `browser-pc-test.cjs`: loopback test only, actual UI and media protocol, fixture auth and stub CSS. Never deploy this server or test owner credentials. No actual user camera/microphone used.

## Evidence
- 14/14 Node checks (`node --test authority.test.mjs call-client.test.mjs http.test.mjs`).
- Actual two Chrome contexts on Yumis-PC, PID 26432, exit0 in 6.58s, archive SHA256 f2ca6b250eb3b146beb60b96c53a536b8cc9366ed08b706e9b3bb9b81363afba. Owner page/public widget bidirectional fake audio/video PASS; stats/mute/hangup/disabled widget/no JS errors PASS. Test used fixture auth and stub CSS, not live permissions or production styling.
- Prior separate live HTTPS test: 7 attempted, 4 completed, 3 missed, 0 technical failures; user confirmed both call directions. Test tunnel, exact DNS and route removed and verified absent.

## Integration gates before any publication
1. Existing PRODUCTION RPC `get_my_specialist_publication_v1` returns specialist_id, slug, mode, state, public_enabled, selected_revision_id and confirms owner via auth.uid. `get_public_specialist_v1` returns canonical published profile_id/revision_id, mode direct_text, admission and slug registry enforced; anon EXECUTE true, owner RPC anon false/authenticated true. Both read-only verified by metadata. STAGING currently returns a *different* legacy owner RPC shape (no specialist_id/slug/mode/revision), so the adapter intentionally fails closed. Need an isolated staging fixture or approved migration to contract parity; must not modify current production. No live token was tested.
2. Add durable server-side activation/statistics and atomic call/presence leases with explicit retention/cleanup, rate limits and authorization; current in-memory store only proves single-process behavior. If using Supabase, plan exact migration/RLS and server-only authorization; no secrets to frontend. Review owner revocation, unpublish and mixed tenant operations. Configure API ingress on exact approved hosts (same-origin client). Public renderer call site still requires integration into the canonical deployment package; identify current Work1 branch and review diff rather than overwrite it.
3. Authenticated short-lived TURN credentials plus actual different-network tests; original and new tests were local/direct only. Browser permissions/notification UX and actual CSS responsive acceptance. Use source registration without fake user/account creation. Production rollout separately agreed, default off and immediate disable/rollback.
