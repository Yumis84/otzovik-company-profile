import assert from 'node:assert/strict';import fs from 'node:fs';import cp from 'node:child_process';import {approvedCompanyVersion,checkCompanyBytes,checkCompanyIntegrity} from '../scripts/company-integrity.mjs';
const root=new URL('../',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('../docs/SPECIALIST_GATEWAY_HASHES_2026-10-27.json',import.meta.url)));
checkCompanyIntegrity(manifest);
for(const file of ['account-company-context.js','account-profile.css','account-home.html']){
 const base=cp.execFileSync('git',['show',manifest.basis+':'+file],{cwd:root,encoding:'utf8'}),approved=approvedCompanyVersion(file,base);
 checkCompanyBytes(file,base,approved);assert.throws(()=>checkCompanyBytes(file,base,approved+'\n/* unexpected change */'),/Unexpected company change/);
}
const profile=fs.readFileSync(new URL('../account-profile.html',import.meta.url),'utf8');
checkCompanyBytes('account-profile.html','',profile);
assert.throws(()=>checkCompanyBytes('account-profile.html','',profile+'\n'),/Unexpected company change/);
console.log('PASS company guard rejects injected changes in all permitted paths and an unchanged path');
