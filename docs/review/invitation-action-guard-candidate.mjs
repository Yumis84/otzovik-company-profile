// REVIEW ONLY; does not write any file, send requests, or alter the integrity guard.
// Node 22+: run from exact aac0252 source tree without arguments to verify Git blob IDs
// and unique replacement anchors, then test. --self-test skips the on-disk source check.
// Integration requires separate review of protected HTML and guard; not an active build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const homeBefore="invites.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await s.rpc('accept_my_company_invitation',{p_invitation_id:b.dataset.accept});if(r.error){alert(r.error.message);b.disabled=false;return}location.reload()});invites.querySelectorAll('[data-decline]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await s.rpc('decline_my_company_invitation',{p_invitation_id:b.dataset.decline});if(r.error){alert(r.error.message);b.disabled=false;return}location.reload()})";
const homeAfter="let invitationBusy=false;\nconst invitationButtons=[...invites.querySelectorAll('[data-accept]'),...invites.querySelectorAll('[data-decline]')];\nconst invitationAction=(id,method)=>async()=>{\n if(!id||invitationBusy)return;\n invitationBusy=true;invitationButtons.forEach(x=>{x.disabled=true});\n try{\n  const r=await s.rpc(method,{p_invitation_id:id});\n  if(r?.error&&[400,401,403,404,422].includes(r.status)){\n   invitationBusy=false;invitationButtons.forEach(x=>{x.disabled=false});\n   alert('Действие отклонено. Проверьте актуальность приглашения.');return;\n  }\n  if(!r||r.error||typeof r.status!=='number'||r.status<200||r.status>=300)throw Error('Unconfirmed invitation response');\n  location.reload();\n }catch{alert('Результат действия не подтверждён. Обновите страницу, чтобы проверить список приглашений.');}\n};\ninvites.querySelectorAll('[data-accept]').forEach(b=>{b.onclick=invitationAction(b.dataset.accept,'accept_my_company_invitation')});\ninvites.querySelectorAll('[data-decline]').forEach(b=>{b.onclick=invitationAction(b.dataset.decline,'decline_my_company_invitation')})";
const accessBefore="if(token){$('accept-card').hidden=false;$('accept').onclick=async()=>{const s=await session();if(!s){sessionStorage.setItem('otzovik_pending_invite',token);location.href='account-login.html?next='+encodeURIComponent('account-access.html?invite='+token);return}$('accept-status').textContent='Подтверждаем доступ…';const r=await sb.rpc('accept_company_access_invitation',{p_token:token});if(r.error){$('accept-status').textContent=r.error.message;return}$('accept-status').textContent='Доступ предоставлен. Компания добавлена в ваш кабинет.';setTimeout(()=>location.href='account-home.html',1200)}}";
const accessAfter="if(token){\n $('accept-card').hidden=false;\n const button=$('accept'),state=$('accept-status');\n let invitationBusy=false;\n button.onclick=async()=>{\n  if(invitationBusy)return;\n  invitationBusy=true;button.disabled=true;\n  try{\n   const auth=await sb.auth.getSession();\n   if(auth.error)throw Error('Session unavailable');\n   if(!auth.data?.session){sessionStorage.setItem('otzovik_pending_invite',token);location.href='account-login.html?next='+encodeURIComponent('account-access.html?invite='+token);return}\n   state.textContent='Подтверждаем доступ…';\n   const r=await sb.rpc('accept_company_access_invitation',{p_token:token});\n   if(r?.error&&[400,401,403,404,422].includes(r.status)){state.textContent='Не удалось принять приглашение. Проверьте аккаунт и актуальность ссылки.';invitationBusy=false;button.disabled=false;return}\n   if(!r||r.error||typeof r.status!=='number'||r.status<200||r.status>=300)throw Error('Unconfirmed invitation response');\n   state.textContent='Доступ предоставлен. Компания добавлена в ваш кабинет.';\n   setTimeout(()=>location.href='account-home.html',1200);\n  }catch{state.textContent='Результат не подтверждён. Обновите страницу, чтобы проверить доступ, прежде чем повторять действие.';}\n };\n}";
const specs=[['account-home.html','81c83cd25e94ec4bdd27c6cb9cd3c2dd40d73299',homeBefore,homeAfter],['account-access.html','b4d5ef0890bcddcea451e25e953e24f6ee34d4da',accessBefore,accessAfter]];
if(!process.argv.includes('--self-test')){
 for(const [path,sha,before,after] of specs){
  const bytes=readFileSync(path);
  const blob=createHash('sha1').update('blob '+bytes.length).update(Buffer.from([0])).update(bytes).digest('hex');
  assert.equal(blob,sha,path+' source drift');
  const source=bytes.toString('utf8');
  assert.equal(source.split(before).length,2,path+' anchor not unique');
  assert.notEqual(source.replace(before,after),source);
  console.log('PASS exact source anchor '+path);
 }
}
const ok={status:200,error:null,data:true},bad={status:403,error:{message:'denied'}};
const deferred=()=>{let resolve;const promise=new Promise(a=>resolve=a);return{promise,resolve}};
function homeFixture(code,rpc){
 const accept=[{dataset:{accept:'A'},disabled:false},{dataset:{accept:'B'},disabled:false}],decline=[{dataset:{decline:'A'},disabled:false},{dataset:{decline:'B'},disabled:false}];
 const calls=[],alerts=[];let reloads=0;
 const invites={querySelectorAll(sel){return sel==='[data-accept]'?accept:decline}};
 const s={rpc(method,args){calls.push([method,args]);return rpc(method,args)}};
 new Function('invites','s','alert','location',code)(invites,s,x=>alerts.push(x),{reload(){reloads++}});
 return{accept,decline,calls,alerts,reloads:()=>reloads};
}
function tokenFixture(code,rpc,auth=async()=>({data:{session:{}}})){
 const nodes={'accept-card':{hidden:true},accept:{disabled:false},'accept-status':{textContent:''}};
 const calls=[],timers=[],stored=[];const location={href:''};let sessions=0;
 const sb={auth:{getSession(){sessions++;return auth()}},rpc(method,args){calls.push([method,args]);return rpc(method,args)}};
 new Function('token','$','session','sb','sessionStorage','location','setTimeout',code)('synthetic-token',id=>nodes[id],async()=> (await sb.auth.getSession()).data.session,sb,{setItem(...args){stored.push(args)}},location,f=>timers.push(f));
 return{nodes,calls,timers,stored,location,sessions:()=>sessions,click:()=>nodes.accept.onclick()};
}
let count=0;async function test(name,fn){await fn();count++;console.log('PASS '+name)}
await test('baseline accept/decline race',async()=>{const d=deferred(),f=homeFixture(homeBefore,()=>d.promise);const p=f.accept[0].onclick(),q=f.decline[0].onclick();assert.equal(f.calls.length,2);d.resolve(ok);await Promise.all([p,q])});
await test('baseline rejected transport locks button',async()=>{const f=homeFixture(homeBefore,async()=>{throw Error('network')});await assert.rejects(f.accept[0].onclick());assert.equal(f.accept[0].disabled,true)});
await test('page-wide lock before await prevents same and other card race/reload',async()=>{const d=deferred(),f=homeFixture(homeAfter,()=>d.promise);const p=f.accept[0].onclick();await f.decline[0].onclick();await f.accept[0].onclick();await f.decline[1].onclick();assert.equal(f.calls.length,1);assert.ok([...f.accept,...f.decline].every(x=>x.disabled));assert.deepEqual(f.calls[0],['accept_my_company_invitation',{p_invitation_id:'A'}]);d.resolve(ok);await p;assert.equal(f.reloads(),1)});
await test('explicit 403 releases all actions and permits other card',async()=>{const f=homeFixture(homeAfter,async()=>bad);await f.accept[0].onclick();assert.ok([...f.accept,...f.decline].every(x=>!x.disabled));await f.decline[1].onclick();assert.deepEqual(f.calls[1],['decline_my_company_invitation',{p_invitation_id:'B'}]);assert.equal(f.reloads(),0)});
await test('transport ambiguity blocks retry until reload',async()=>{const f=homeFixture(homeAfter,async()=>{throw Error('network')});await f.accept[0].onclick();await f.decline[0].onclick();assert.equal(f.calls.length,1);assert.equal(f.reloads(),0);assert.match(f.alerts[0],/Обновите страницу/)});
await test('missing/timeout/conflict/500 response never reports success',async()=>{for(const r of [null,{status:500,error:null},{status:503,error:{}},{status:408,error:{}},{status:409,error:{}}]){const f=homeFixture(homeAfter,async()=>r);await f.accept[0].onclick();assert.equal(f.reloads(),0);assert.equal(f.decline[0].disabled,true)}});
await test('token baseline sends duplicate acceptance',async()=>{const d=deferred(),f=tokenFixture(accessBefore,()=>d.promise);const p=f.click(),q=f.click();await Promise.resolve();await Promise.resolve();await Promise.resolve();await Promise.resolve();assert.equal(f.calls.length,2);d.resolve(ok);await Promise.all([p,q])});
await test('token single flight begins before auth await',async()=>{const d=deferred(),f=tokenFixture(accessAfter,()=>d.promise);const p=f.click();await f.click();assert.equal(f.sessions(),1);assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],['accept_company_access_invitation',{p_token:'synthetic-token'}]);assert.equal(f.nodes.accept.disabled,true);d.resolve(ok);await p;assert.equal(f.timers.length,1);f.timers[0]();assert.equal(f.location.href,'account-home.html')});
await test('token unauthenticated preserves login destination',async()=>{const f=tokenFixture(accessAfter,async()=>ok,async()=>({data:{session:null}}));await f.click();assert.equal(f.calls.length,0);assert.equal(f.location.href,'account-login.html?next='+encodeURIComponent('account-access.html?invite=synthetic-token'));assert.equal(f.stored.length,1)});
await test('token explicit rejection enables manual retry',async()=>{const f=tokenFixture(accessAfter,async()=>bad);await f.click();assert.equal(f.nodes.accept.disabled,false);assert.equal(f.timers.length,0)});
await test('token auth/transport/conflict never reports success',async()=>{for(const f of [tokenFixture(accessAfter,async()=>ok,async()=>{throw Error('auth')}),tokenFixture(accessAfter,async()=>{throw Error('network')}),tokenFixture(accessAfter,async()=>null),tokenFixture(accessAfter,async()=>({status:409,error:{}}))]){await f.click();await f.click();assert.equal(f.sessions(),1);assert.equal(f.timers.length,0);assert.match(f.nodes['accept-status'].textContent,/Результат не подтверждён/)}});
console.log('TOTAL '+count+'/11 mock scenarios PASS');
