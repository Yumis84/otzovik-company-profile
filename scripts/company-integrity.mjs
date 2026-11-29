import fs from 'node:fs';import cp from 'node:child_process';import assert from 'node:assert/strict';import crypto from 'node:crypto';
const root=new URL('../',import.meta.url);
const basis='76b3fa7a99df04d320b022a5a777fdbdf897b826';
const contextImport="import {installNavigation} from './account-shared-navigation.js';\n";
const anchor="ensureHomeNav();\nensureSourcesNav();\n";
const install="installNavigation(document.querySelector('main nav[aria-label=\"Навигация кабинета\"]'));\n";
const cssAddition='/* Keep the existing profile form within narrow mobile viewports. */\n.editor-layout .editor,.editor-layout .editor fieldset{min-width:0}\n@media(max-width:400px){.editor-head{flex-wrap:wrap}}\n';
export function approvedCompanyVersion(file,original){
 if(file==='account-company-context.js'){
  assert.equal(original.split(anchor).length,2,'Company navigation insertion anchor must be unique');
  return contextImport+original.replace(anchor,anchor+install);
 }
 if(file==='account-profile.css')return original+cssAddition;
 if(file==='account-home.html'){
  const old='<span class="status">Черновик · только вам</span>';
  assert.equal(original.split(old).length,2,'Specialist status replacement must be unique');
  return original.replace(old,'<span class="status">Публикация — в редакторе</span>');
 }
 return original;
}
export function checkCompanyBytes(file,original,actual){
 const work1Pins={'account-reviews.html': 'c7bdcac48b5d6421e2f99538f176ce2fdb4f7ee5f825439272eb09979b5e02c3', 'account-media.html': '004f444bd16204dcd52d53a31a7fafca68236914270b477de00905dcf4e3be3a', 'account-services.html': '8aa904fdd8e28d620b026bd4afc5aa08ca01806636b57b2209a7b7e77b249453', 'account-qna.html': 'aa8119c6eb231de36959fa5572663d927a9ff5c510b7d6b7c777ea7ed23ea09b'};
 if(Object.hasOwn(work1Pins,file)){assert.equal(crypto.createHash('sha256').update(actual).digest('hex'),work1Pins[file],'Unexpected company change: '+file);return;}
 if(file==='account-notifications.html'){
  assert.equal(crypto.createHash('sha256').update(actual).digest('hex'),'8a06b2a9e70c12b7fbd0dcb40723a0062347a756ec9bc857e7bbd5668ba1d960','Unexpected company change: '+file);
  return;
 }
 if(file==='account-profile.html'){
  assert.equal(crypto.createHash('sha256').update(actual).digest('hex'),'888ce730afd7d967c47b90112bebe8797a41c926cd3348d1722a7e7788845007','Unexpected company change: '+file);
  return;
 }
 if(file==='account-access.html'){
  assert.equal(crypto.createHash('sha256').update(actual).digest('hex'),'344a4fb0e9bf16abcc3b6bdca462dd3f03151adfdfaf0ac5f9f26c6e80e507e5','Unexpected company change: '+file);
  return;
 }
assert.equal(actual,approvedCompanyVersion(file,original),'Unexpected company change: '+file);}
export function checkCompanyIntegrity(manifest){
 assert.equal(manifest.basis,basis,'Company baseline cannot drift');
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'});
 const protectedSource=JSON.parse(git('show','a5a9a09c75646337b3037e6d62cc3281cd625d99:docs/SPECIALIST_GATEWAY_HASHES_2026-10-27.json'));
 assert.deepEqual(manifest.companySource,protectedSource.companySource,'Protected company file list cannot be weakened');
 for(const file of manifest.companySource.files){const original=git('show',basis+':'+file),actual=git('show','HEAD:'+file);checkCompanyBytes(file,original,actual);assert.equal(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n'),actual,'Worktree differs from HEAD: '+file);}
 const changed=git('diff','--name-only',basis,'HEAD','--','account*.html','account*.js','account*.css').trim().split('\n').filter(Boolean);
 for(const file of changed){if(file.startsWith('account-specialist-')||file==='account-create-specialist.html')continue;assert(['account-company-context.js','account-profile.css','account-shared-navigation.js','account-home.html','account-access.html','account-profile.html','account-services.html','account-qna.html','account-media.html','account-reviews.html','account-notifications.html'].includes(file),'Unexpected company path: '+file);}
 const shared=fs.readFileSync(new URL('../account-shared-navigation.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
 const expected='261c7d602b1ed94b63466e4b8e7d9bc65e4dfdd33a852c0d02060cc682b6788e';assert.equal(crypto.createHash('sha256').update(shared).digest('hex'),expected,'Shared navigation drift');
 assert.equal(git('show','HEAD:account-shared-navigation.js'),shared,'Shared navigation worktree drift');
 console.log('PASS company guard: '+manifest.companySource.files.length+' protected files; three exact transformations, pinned invitation escaping and pinned shared menu');
}
