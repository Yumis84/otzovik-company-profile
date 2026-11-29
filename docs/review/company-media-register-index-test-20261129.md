# Final focused PG17 uniqueness supplement regression

2026-11-29. Review-only; not installed on hosted staging.

- Base static RPC candidate: f7776aee5431e210265ec331edb3521e7ff2742f.
- Exact unique-index supplement: 7292f2cdfbab40e347bc27a13bcdd8b2f1c4158e, docs/review/company-media-register-pg17-evidence-20261129.md.
- Existing Windows PG17.11 binary; disposable synthetic tables/roles/storage metadata; no external network, no real profiles/photos.
- Original runner SHA256 466bb7ab7015dd197f7c1b0db5ded1c67f8b187caf65c0504bb50b348cb6acbd.
- Focused wrapper C:\Users\Yumis\otzovik-company-media-index-regression-20261129.py SHA256 c6649107126c6a987865cb18a94d11a7ff19fc038891a0c92a0acac539af4406. Runs the exact forward and index SQL in an isolated fixture, committing only inside the fixture; previously passed role tests retained from earlier run.
- PID 38632, port 58545, exit 0, runtime 10.10s.

```text
PASS exact function + unique index install
PASS unique index READ COMMITTED interior: one published, blocked 1.20s
PASS unique index READ COMMITTED exterior: one published, blocked 1.20s
PASS REPEATABLE READ second writer rejected (23505/40001)
PASS fresh transaction retry, exactly one published
PASS unrelated company/kind preserved
PASS index rollback
PASS exact rollback and original failure restored
PASS synthetic PG17 test (not full staging/Storage/JWT)
PASS disposable PG stopped
PASS temporary fixture removed
```

Post-run check: no test temp directory, no listener on 58545; pre-existing 5432 still listening. First run of initial test encountered Windows pg_ctl pipe timeout; stopped exact scratch before correcting wrapper and rerunning. No working database changes.

Verdict: PASS synthetic PG17 scope for combined exact function + index candidate. Independent CRITIC review and explicit staging approval remain required. Actual staged schema/full constraints, concurrent revoke/purge, signed JWT/browser, Storage bytes, and guarded deployment/rollback are not proven by this fixture. Before a hosted apply, freeze one static migration+rollback pair, check actual index predicate/columns and owner, direct grants, current duplicate count, schema fingerprint and lock budget; stop on mismatch. Do not apply the function-only candidate, which reproduced duplicate published rows at REPEATABLE READ. Do not turn on publication flag or modify production.
