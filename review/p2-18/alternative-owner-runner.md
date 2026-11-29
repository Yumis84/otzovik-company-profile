# Alternative owner-controlled staging runner — proposal, NOT GO

Candidate: Yumis84/otzovik-public-profiles ba7f396ea24f0d2c561a2f5dfda6670349e5d292. CI 46317815706 success. GitHub private branch protection unavailable (403); existing workflow remains disabled. No new infrastructure.

## Before any credential
1. Coordinator identifies existing owner-controlled authorized isolated runner; no Edik PC, no disk G:, no stopped lab. Verify production egress denied and staging origin allowed. If unavailable STOP.
2. Fetch exact detached commit, verify HEAD, clean worktree, exact independently reviewed source blobs. No mutable branch or unreviewed scripts. Freeze workspace against other writers. Publisher blob 1505eb86e02b452771489762710da28e7ec74fb6; verify worker/media/renderer against review package and exact commit.
3. Create isolated Python venv; obtain Pillow 12.1.1 binary wheel matching interpreter/platform from trusted index, independently verify SHA256 against approved distribution metadata, install offline with --no-index --require-hashes and pinned requirements. No source builds. Record interpreter/platform/wheel digest; no credentials present. Disable user site and inherited Python injection paths. Verify import and exact candidate regression with synthetic key only. Do not repeat already passed CI unless runner-specific validation requires it.
4. Independent CRITIC acceptance and explicit owner GO for exact runner/candidate. No self-approval.

## Credential and execution gates
Only existing trusted local secret injection under owner control, scoped to staging project salmcnhexlftrgtiryyo. No extracting GitHub Environment secret, no chat, command-line argument, persistent file or logs. If injection unavailable STOP. Disable shell tracing. Verify staging health and exact approved attempt; no broad queue claim. Owner manually runs prepare with exact attempt UUID; record sanitized outcome and clear process credential. No public delivery flag/bootstrap change under this proposal.

Separate owner GO for controlled flag/bootstrap per canonical BOOTSTRAP-50-RUNBOOK.md. Independent anonymous HTTPS GET and digest evidence, then exact confirm-public attempt/run/slug/revision/index_sha256. Clear credential again. Ambiguous results follow operator-recovery.md, no blind retry. Complete E2E-50-ACCEPTANCE.md only after authorization. No production, no automatic scheduling, no git push.

## Open gates
Runner isolation, trusted credential injection, platform-specific wheel digest, independent review, exact attempt and owner execution authorization are NOT VERIFIED. This document is inert; it grants no execution authority.
