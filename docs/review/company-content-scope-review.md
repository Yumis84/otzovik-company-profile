# Company selection and client content review

Review only. No protected files, active guard, database or deployed assets changed.
Baseline: combined offline archive 161cf6d, SHA256 8fa00aebc6c753cf611ab3a3dfa9fe70454343b092c9a418b5c6ef14e60b829f.
Source: 3fc078cbd173e7c43e036af90a90914247d8d004.

## Verified static findings

- Reviews and sources select the first company if an explicitly requested company is not in the membership list. Shared company context can also replace the requested company ID with the first accessible company. This can cause a write to the wrong accessible company, not an authorization bypass. Q&A itself rejects an explicit missing company, but shared navigation can still misleadingly switch the displayed company.
- Reviews: response click handler has no page-wide single-flight lock; switching the select re-enables buttons while RPC pending. It trusts any error-free response and synthesizes published content without checking result. Q&A similarly trusts error-free responses, enables write before list read succeeds and resets inputs before confirmation. Sources add/archive lack full operation lock and confirmed response checking.
- Read-only staging function metadata confirms: respond_to_my_company_review => JSONB id/review_id/status=published/role; upsert_my_company_question_answer => JSONB id/status=draft|published/role; add source => id/company_id/status/duplicate/reactivated; archive source => id/company_id/status=archived. Review/Q&A write requires verified owner/admin/manager; sources requires verified owner/admin. No mutation calls executed.
- Browser baseline prepared but remote write call 644c3089-d07f-4895-80a6-3099ec2dcdca was pending, initial Node launch failed MODULE_NOT_FOUND; no browser PASS/FAIL recorded. Do not retry pending write. Poll get_tool_result then execute existing saved file only after success, with fresh offline mock contexts. Test path: offline-company-content-browser-review-161cf6d.mjs in existing Yumis-PC build folder.

## Exact selection correction proposal

Only selection scope here. Further mutation fixes require browser evidence and exact review. Source blobs:
- account-reviews.html: 8cd62f94e18907c36a2f7a46cc258952d507d1d7
- account-sources.html: 6ada468343aac4badda148026648243deab69366
- account-company-context.js: e26b1c4a8c86ce41b5a64a48ecc5054c33a100ec

All 8 source replacement anchors verified unique in exact GitHub contents. Candidate not applied; shared context and sources require explicit protected-scope review, not blanket guard weakening. Validate valid URL selection, invalid explicit selection (no content fetch/write for any fallback company, no URL or label switch), stale saved selection without URL, cross-page links, owner/admin/manager/analyst behavior. Do not claim real backend access test.

```json
{
  "account-reviews.html": [
    [
      "if(urlCompanyId)saveCompanyId(urlCompanyId);",
      ""
    ],
    [
      "if(found)return found}return list[0]||null};",
      "if(found)return found}return urlCompanyId?null:list[0]||null};"
    ],
    [
      "const activeCompanyId=localStorage.getItem('otzovik_active_company_id')||sessionStorage.getItem('otzovik_active_company_id')||requestedCompanyId;",
      "const activeCompanyId=requestedCompanyId;"
    ]
  ],
  "account-sources.html": [
    [
      "if(urlCompanyId)saveCompanyId(urlCompanyId);",
      ""
    ],
    [
      "if(found)return found}return list[0]||null};",
      "if(found)return found}return urlCompanyId?null:list[0]||null};"
    ]
  ],
  "account-company-context.js": [
    [
      "if(urlCompanyId){localStorage.setItem('otzovik_active_company_id',urlCompanyId);sessionStorage.setItem('otzovik_active_company_id',urlCompanyId)}",
      "// Explicit selection is persisted only after authenticated membership lookup."
    ],
    [
      "if(!row&&rows.length)row=rows[0];",
      "if(!row&&!urlCompanyId&&rows.length)row=rows[0];"
    ],
    [
      "const membership=row?.membership||{};applyRoleAccess(membership.role);",
      "const membership=row?.membership||{};if(urlCompanyId&&!company){nameEl.textContent='Нет доступа к выбранной компании';avatar.textContent='К';applyRoleAccess('analyst');return;}applyRoleAccess(membership.role);if(company?.id){localStorage.setItem('otzovik_active_company_id',company.id);sessionStorage.setItem('otzovik_active_company_id',company.id);}"
    ]
  ]
}
```

## Next steps

1. Confirm baseline actual browser reproductions and review exact scope proposal.
2. Review exact mutation guards: single flight across controls, check returned identity/status and membership, hold inputs/lock on ambiguous outcome; require fresh list after acknowledged write. No automatic retry of non-idempotent creates.
3. Re-run only affected scenarios; exact guard integration must preserve prior restrictions. No runtime change or deployment until independent review. ChatGPT2 exclusively owns publisher decoder/dependency work; COORD owns cabinet UI.
