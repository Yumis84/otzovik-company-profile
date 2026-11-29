// REVIEW ONLY. Generates exact proposed guard/test bytes in memory, no writes.
// Run with node <file> <clean 45faea04 checkout> [exact historical home HTML file].
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const root=process.argv[2]||'C:\\Users\\Yumis\\otzovik-preview-build-45faea04\\source';
const git=(...a)=>execFileSync('git',['-C',root,...a]);
const sha=b=>createHash('sha1').update('blob '+b.length).update(Buffer.from([0])).update(b).digest('hex');
assert.equal(git('rev-parse','HEAD').toString().trim(),'45faea04077f1c46d9ea53d618184b6e6ba5699f');
const hashes={'account-home.html':'81c83cd25e94ec4bdd27c6cb9cd3c2dd40d73299','account-access.html':'b4d5ef0890bcddcea451e25e953e24f6ee34d4da','account-media.html':'d1685f1f372ec4648a1ea36ed95c880b214a55d5','docs/review/account-media-upload-guard-candidate.html.txt':'62ce7ec6c30f3af90c77da747dac6a0b26bfdbcb','scripts/company-integrity.mjs':'596087c4420592abcb0edec50f5276825b245957','tests/company-integrity.mjs':'15650147834ec3318df9724b34234d0d9a008ede'};
const get=p=>{const b=git('show','HEAD:'+p);assert.equal(sha(b),hashes[p]);return b.toString()};
const baseline=process.argv[3]?readFileSync(process.argv[3],'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'):git('show','76b3fa7a99df04d320b022a5a777fdbdf897b826:account-home.html').toString();
assert.equal(sha(Buffer.from(baseline)),'73dc9ab1819464635da9447dd2e282de720638e4');
const oldMedia=get('account-media.html'),newMedia=get('docs/review/account-media-upload-guard-candidate.html.txt');
const section=(s,a)=>{const i=s.indexOf(a);assert.ok(i>=0);return s.slice(i,s.indexOf('</script>',i))};
const edits={'account-home.html':[["invites.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await s.rpc('accept_my_company_invitation',{p_invitation_id:b.dataset.accept});if(r.error){alert(r.error.message);b.disabled=false;return}location.reload()});invites.querySelectorAll('[data-decline]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await s.rpc('decline_my_company_invitation',{p_invitation_id:b.dataset.decline});if(r.error){alert(r.error.message);b.disabled=false;return}location.reload()})","let invitationBusy=false;\nconst invitationButtons=[...invites.querySelectorAll('[data-accept]'),...invites.querySelectorAll('[data-decline]')];\nconst invitationAction=(id,method)=>async()=>{\n if(!id||invitationBusy)return;\n invitationBusy=true;invitationButtons.forEach(x=>{x.disabled=true});\n try{\n  const r=await s.rpc(method,{p_invitation_id:id});\n  if(r?.error&&[400,401,403,404,422].includes(r.status)){\n   invitationBusy=false;invitationButtons.forEach(x=>{x.disabled=false});\n   alert('Действие отклонено. Проверьте актуальность приглашения.');return;\n  }\n  if(!r||r.error||typeof r.status!=='number'||r.status<200||r.status>=300)throw Error('Unconfirmed invitation response');\n  location.reload();\n }catch{alert('Результат действия не подтверждён. Обновите страницу, чтобы проверить список приглашений.');}\n};\ninvites.querySelectorAll('[data-accept]').forEach(b=>{b.onclick=invitationAction(b.dataset.accept,'accept_my_company_invitation')});\ninvites.querySelectorAll('[data-decline]').forEach(b=>{b.onclick=invitationAction(b.dataset.decline,'decline_my_company_invitation')})"]],'account-access.html':[["if(token){$('accept-card').hidden=false;$('accept').onclick=async()=>{const s=await session();if(!s){sessionStorage.setItem('otzovik_pending_invite',token);location.href='account-login.html?next='+encodeURIComponent('account-access.html?invite='+token);return}$('accept-status').textContent='Подтверждаем доступ…';const r=await sb.rpc('accept_company_access_invitation',{p_token:token});if(r.error){$('accept-status').textContent=r.error.message;return}$('accept-status').textContent='Доступ предоставлен. Компания добавлена в ваш кабинет.';setTimeout(()=>location.href='account-home.html',1200)}}","if(token){\n $('accept-card').hidden=false;\n const button=$('accept'),state=$('accept-status');\n let invitationBusy=false;\n button.onclick=async()=>{\n  if(invitationBusy)return;\n  invitationBusy=true;button.disabled=true;\n  try{\n   const auth=await sb.auth.getSession();\n   if(auth.error)throw Error('Session unavailable');\n   if(!auth.data?.session){sessionStorage.setItem('otzovik_pending_invite',token);location.href='account-login.html?next='+encodeURIComponent('account-access.html?invite='+token);return}\n   state.textContent='Подтверждаем доступ…';\n   const r=await sb.rpc('accept_company_access_invitation',{p_token:token});\n   if(r?.error&&[400,401,403,404,422].includes(r.status)){state.textContent='Не удалось принять приглашение. Проверьте аккаунт и актуальность ссылки.';invitationBusy=false;button.disabled=false;return}\n   if(!r||r.error||typeof r.status!=='number'||r.status<200||r.status>=300)throw Error('Unconfirmed invitation response');\n   state.textContent='Доступ предоставлен. Компания добавлена в ваш кабинет.';\n   setTimeout(()=>location.href='account-home.html',1200);\n  }catch{state.textContent='Результат не подтверждён. Обновите страницу, чтобы проверить доступ, прежде чем повторять действие.';}\n };\n}"]],'account-media.html':[[section(oldMedia,"document.getElementById('media-form').addEventListener('submit',async"),section(newMedia,'function createMediaSubmitHandler')],["const openUpload=k=>{kind.value=k;file.click()};","const openUpload=k=>{if(form.dataset.uploadBusy==='true')return;kind.value=k;file.click()};"]]};
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b)};
const addition='const combinedEdits='+JSON.stringify(edits)+';\n'+"function exactCombinedReplace(text,from,to,file){\n assert.equal(text.split(from).length,2,'Unexpected company change: '+file+' (combined anchor)');\n return text.replace(from,to);\n}\nexport function approvedCombinedCompanyVersion(file,previous){\n for(const [from,to] of (Object.hasOwn(combinedEdits,file)?combinedEdits[file]:[]))previous=exactCombinedReplace(previous,from,to,file);\n return previous;\n}\nexport function checkCompanyBytes(file,original,actual){\n for(const [from,to] of [...(Object.hasOwn(combinedEdits,file)?combinedEdits[file]:[])].reverse())actual=exactCombinedReplace(actual,to,from,file);\n checkPreviousCompanyBytes(file,original,actual);\n}\n";
const guard=get('scripts/company-integrity.mjs'),tests=get('tests/company-integrity.mjs');
assert.equal(readFileSync(join(root,'scripts/company-integrity.mjs'),'utf8').replace(/\r\n/g,'\n'),guard);
const nextGuard=exact(exact(guard,'export function checkCompanyBytes(file,original,actual){','function checkPreviousCompanyBytes(file,original,actual){'),'export function checkCompanyIntegrity(manifest){',addition+'export function checkCompanyIntegrity(manifest){');
let nextTests=exact(tests,'import {approvedCompanyVersion,checkCompanyBytes,checkCompanyIntegrity}','import {approvedCompanyVersion,approvedCombinedCompanyVersion,checkCompanyBytes,checkCompanyIntegrity}');
nextTests=exact(nextTests,'approved=approvedCompanyVersion(file,base);','approved=approvedCombinedCompanyVersion(file,approvedCompanyVersion(file,base));');
nextTests=exact(nextTests,'const profile=fs.readFileSync',"for(const file of ['account-access.html','account-media.html']){\n const actual=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\\r\\n/g,'\\n');\n checkCompanyBytes(file,'',actual);\n assert.throws(()=>checkCompanyBytes(file,'',actual+'\\n'),/Unexpected company change/);\n}\nconst profile=fs.readFileSync");
const url=pathToFileURL(join(root,'scripts/company-integrity.mjs')).href;
const load=s=>import('data:text/javascript;base64,'+Buffer.from(s.replaceAll('import.meta.url',JSON.stringify(url))).toString('base64'));
const previous=await load(guard),candidate=await load(nextGuard);
let pos=0,neg=0;
for(const file of Object.keys(edits)){
 const base=file==='account-home.html'?baseline:'',old=get(file);
 previous.checkCompanyBytes(file,base,old);
 const proposed=candidate.approvedCombinedCompanyVersion(file,old);
 if(file==='account-media.html')assert.equal(proposed,newMedia);
 candidate.checkCompanyBytes(file,base,proposed);pos++;
 const after=edits[file][0][1];
 for(const mutation of [old,proposed+'\n',proposed.replace('<title>','<title>UNAPPROVED'),exact(proposed,after,after.slice(0,1)+'/*UNAPPROVED*/'+after.slice(1)),exact(proposed,after,after+after)]){
  assert.notEqual(mutation,proposed);assert.throws(()=>candidate.checkCompanyBytes(file,base,mutation),/Unexpected company change/);neg++;
 }
 console.log('PASS '+file+' exact positive and 5 negative mutations');
}
const profile=git('show','HEAD:account-profile.html').toString();
candidate.checkCompanyBytes('account-profile.html','',profile);pos++;
assert.throws(()=>candidate.checkCompanyBytes('account-profile.html','',profile+'\n'),/Unexpected company change/);neg++;
for(const [name,s] of [['guard',nextGuard],['tests',nextTests]]){
 execFileSync(process.execPath,['--input-type=module','--check'],{input:s});
 console.log('Proposed '+name+' SHA256 '+createHash('sha256').update(s).digest('hex'));
}
console.log('TOTAL '+pos+' positive / '+neg+' negative PASS');
