# Concurrent registration / purge / membership revoke — PG17 evidence

Exact atomic candidate 32c45a412ffd82de6b7107c1aae274bf95dc28ca. Competing RPC definitions prepare_my_company_photo_purge(uuid,uuid) and owner_remove_company_member(uuid,uuid) read from actual staging catalog; installed verbatim in synthetic PG17.11 fixture alongside the candidate. No real accounts, Storage bytes or staging mutation. Existing PC runner, focused wrapper otzovik-company-media-concurrent-rpc-20261129.py, PID36992, loopback 54939, exit0, 11.85s.

```
PASS exact candidate and installed competing RPC definitions loaded
PASS purge first: reactivation denied 55000, waited 1.21s
PASS registration first: purge denied P0002, waited 1.21s
PASS revoke first: registration denied 42501, waited 1.20s
PASS registration first: revoke waits, subsequent registration denied, waited 1.21s
PASS unrelated photos preserved
PASS exact rollback and original failure restored
PASS disposable PG stopped
PASS temporary fixture removed
```

Two sessions, READ COMMITTED, overlapping transactions, both orderings, assertions on surviving row status/tombstone and unrelated photos. No deadlock observed in these cases. Earlier RC/RR uniqueness and role/argument regressions retained. Full staging schema, actual JWT/Storage/browser and final independent review still required. No hosted application authorized by this evidence.
