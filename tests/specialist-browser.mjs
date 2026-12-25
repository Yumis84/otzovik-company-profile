import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {database,A,B} from './database.mjs';
import {addressFixture,fillConfirmedBranchAddress} from './address-fixture.mjs';
import {buildPages} from '../scripts/build-pages.mjs';
await buildPages();
const db=await database();
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
let user=A,failRPC=null,throwRPC=null,calls=[],slowRPC=null,authMode='confirm',authFail=false,authCalls=[];
const records={locations:[],services:[],media:[]};
const context=await browser.newContext();
await context.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'text/javascript',body:await fs.readFile(new URL('./browser-client-stub.js',import.meta.url),'utf8')});
 if(url.origin==='http://cabinet.test'){
  if(!/^\/account-[a-z-]+\.(html|js|css)$/.test(url.pathname))return route.fulfill({status:404,body:''});
  return route.fulfill({contentType:url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':'text/html',body:await fs.readFile(new URL('../_site'+url.pathname,import.meta.url),'utf8')});
 }
 return route.abort(); // No production traffic possible.
});
const sessionFor=actor=>actor?{user:{id:actor,email:'test@example.invalid'},access_token:'test.'+Buffer.from(JSON.stringify({sub:actor,session_id:'fixture-session-'+actor})).toString('base64url')+'.test'}:null;
await context.exposeBinding('testSession',()=>sessionFor(user));
await context.exposeBinding('testFunction',async(_,name,{body}={})=>{
 assert.equal(name,'company-locality-pilot');
 const allowed=(await db.call(user,'get_my_companies')).some(x=>x.company.id===body?.company_id&&x.membership.verification_status==='verified'&&['owner','admin'].includes(x.membership.role));
 const data=allowed?addressFixture(body,body.company_id):null;
 return data?{data,error:null}:{data:null,error:{message:'Fixture mode unavailable'}};
});
await context.exposeBinding('testAuth',async(_,name,args)=>{
 authCalls.push({name,args});if(authFail)throw new Error('Offline');
 if(name==='logout'){user=null;return {error:null};}
 if(name==='login'||authMode==='immediate')user=B;
 return {data:{session:user?{user:{id:user}}:null},error:null};
});
await context.exposeBinding('testTable',async(_,q)=>{
 assert.equal(q.table,'company_media');
 const allowed=(await db.call(user,'get_my_companies')).map(x=>x.company.id);
 let data=records.media.filter(x=>allowed.includes(x.company_id)&&q.filters.every(([k,v])=>x[k]===v));
 return {data:q.single?(data[0]||null):data,error:null};
});
await context.exposeBinding('testRPC',async(_,name,args={})=>{
 calls.push({name,args});
 if(slowRPC===name)await new Promise(r=>setTimeout(r,250));
 if(throwRPC===name)throw new Error('Simulated offline');
 if(failRPC===name)return {data:null,error:{code:'PGRST202',message:'Not installed'}};
 if(name==='get_my_pending_company_invitations')return {data:[],error:null};
 // Unchanged company subsystem RPCs use a contract stub, not a claim of backend acceptance.
 if(name==='get_my_company_publication_status')return {data:{status:'unknown'},error:null};
 if(name==='get_public_company_profile_v2')return {data:{locations:[],services:[]},error:null};
 if(['get_my_company_locations','create_my_company_location','get_my_company_services','create_my_company_service','get_my_company_access','register_my_company_media'].includes(name)){
  const row=(await db.call(user,'get_my_companies')).find(x=>x.company.id===args.p_company_id);
  if(!row)return {data:null,error:{code:'42501',message:'access_denied'}};
  if(name==='get_my_company_access')return {data:{members:[{user_id:user,email:'test@example.invalid',role:row.membership.role,verification_status:'verified'}],invitations:[]},error:null};
  const kind=name.includes('location')?'locations':name.includes('service')?'services':'media';
  if(name.startsWith('get_'))return {data:records[kind].filter(x=>x.company_id===args.p_company_id),error:null};
  const record={id:crypto.randomUUID(),company_id:args.p_company_id,status:'published',...(kind==='locations'?{location_kind:'branch'}:{}),...Object.fromEntries(Object.entries(args).map(([k,v])=>[k.replace(/^p_/,''),v]))};records[kind].push(record);return {data:record,error:null};
 }
 const names={update_my_company_profile:['p_company_id','p_name','p_description','p_website','p_phone','p_city','p_email'],create_my_specialist_draft:['p_display_name','p_slug','p_profession','p_specialization','p_city','p_description'],update_my_specialist_draft:['p_id','p_display_name','p_profession','p_specialization','p_city','p_description'],create_my_company:['p_name','p_slug','p_website','p_phone','p_city','p_email'],get_my_companies:[],get_my_specialists:[]}[name];
 assert(names,'Unexpected RPC '+name);assert.deepEqual(Object.keys(args).sort(),[...names].sort());
 try{return {data:await db.call(user,name,names.map(n=>args[n])),error:null};}catch(e){return {data:null,error:{code:e.code,message:e.message}};}
});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const open=path=>page.goto('http://cabinet.test/'+path);
const note=()=>page.locator('#save-note');
const waitReady=()=>page.locator('#save:not([disabled])').waitFor();
let count=0;const test=async(name,fn)=>{await fn();console.log('PASS browser',++count,name);};
try{
let id;
await test('registration confirmation → login → chooser; empty account; login network retry',async()=>{
 user=null;await open('account-login.html');await page.locator('#signupTab').click();
 await page.locator('#email').fill('new@example.invalid');await page.locator('#password').fill('acceptance-password');await page.locator('#submit').click();await page.locator('#status').filter({hasText:'Проверьте почту'}).waitFor();
 const redirect=authCalls.at(-1).args.options.emailRedirectTo;
 assert.equal(new URL(redirect).searchParams.get('next'),'account-create-profile.html');
 await page.goto(redirect);await page.locator('#email').fill('new@example.invalid');await page.locator('#password').fill('acceptance-password');
 authFail=true;await page.locator('#submit').click();await page.locator('#status').filter({hasText:'Проверьте соединение'}).waitFor();assert(await page.locator('#submit').isEnabled());authFail=false;
 await page.locator('#submit').click();await page.waitForURL('**/account-create-profile.html');
 await open('account-home.html');await page.getByText('Пока нет профилей',{exact:true}).waitFor();
 user=null;authMode='immediate';await open('account-login.html');await page.locator('#signupTab').click();await page.locator('#email').fill('immediate@example.invalid');await page.locator('#password').fill('acceptance-password');await page.locator('#submit').click();await page.waitForURL('**/account-create-profile.html');authMode='confirm';user=A;
});
await test('mobile chooser → actual create RPC → same profile → update → reload',async()=>{
 await page.setViewportSize({width:390,height:844});
 await open('account-create-profile.html');assert.equal(await page.locator('.type-icon svg').count(),2);assert.equal(await page.getByRole('link',{name:/Создать компанию/}).count(),1);await page.getByRole('link',{name:/Создать компанию/}).click();await page.waitForURL('**/account-create-company.html');await page.locator('#name').waitFor();await open('account-create-profile.html');await page.getByRole('link',{name:/Индивидуальный специалист/}).click();await waitReady();
 await page.locator('[name=display_name]').fill('Иван Мастер');await page.locator('[name=slug]').fill('ivan-master');await page.locator('[name=profession]').fill('Фотограф');await page.locator('[name=specialization]').fill('Портреты');assert(await page.locator('[name=city]').getAttribute('readonly')!==null);await page.locator('[name=description]').fill('Описание <img src=x onerror=alert(1)>');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('#save').click();await note().filter({hasText:'Изменения сохранены'}).waitFor();await page.waitForURL('**/account-create-specialist.html?id=*');const createdId=new URL(page.url()).searchParams.get('id');assert.equal(await page.locator('.editor-nav a[href^="account-specialist-services.html?id="]').getAttribute('href'),'account-specialist-services.html?id='+createdId);assert.equal(await page.locator('[name=slug]').getAttribute('readonly'),'');calls=[];await page.locator('#save').click();await note().filter({hasText:'Изменения сохранены'}).waitFor();await waitReady();assert.equal(calls.filter(x=>x.name==='create_my_specialist_draft').length,0);assert.equal(calls.find(x=>x.name==='update_my_specialist_draft')?.args.p_id,createdId);assert.equal((await db.call(A,'get_my_specialists')).length,1);await open('account-home.html');await page.getByText('Иван Мастер',{exact:true}).waitFor(); assert.equal(await page.locator('.specialist-card .specialist-avatar svg').count(),1); assert.equal(await page.locator('.specialist-card .company-avatar').count(),0);
 const [item]=await db.call(A,'get_my_specialists');id=item.id;assert.equal(item.description,'Описание <img src=x onerror=alert(1)>');
 await page.getByRole('link',{name:/Редактировать специалиста/}).click();await waitReady();
 assert.equal(await page.locator('[name=slug]').getAttribute('readonly'),'');assert.equal(await page.locator('[name=description]').inputValue(),item.description);
 await page.locator('[name=display_name]').fill('Иван Обновлённый');await page.locator('[name=description]').fill('Новое описание');await page.locator('#save').click();await note().filter({hasText:'Изменения сохранены'}).waitFor();assert.equal(new URL(page.url()).searchParams.get('id'),id);await page.reload();await waitReady();assert.equal(await page.locator('[name=description]').inputValue(),'Новое описание');
});
await test('unauthenticated edit preserves id through login; no data RPC before auth',async()=>{
 user=null;calls=[];await open('account-create-specialist.html?id='+id);await page.waitForURL('**/account-login.html?*');
 assert.equal(new URL(page.url()).searchParams.get('next'),'account-create-specialist.html?id='+id);assert.equal(calls.length,0);
 user=A;await page.reload();await page.waitForURL('**/account-create-specialist.html?id='+id);await waitReady();
});
await test('specialist-only user login lands in cabinet',async()=>{
 await open('account-login.html');await page.waitForURL('**/account-home.html');await page.getByText('Иван Обновлённый',{exact:true}).waitFor();
});
await test('foreign profile and malformed id fail closed',async()=>{
 user=B;await open('account-create-specialist.html?id='+id);await note().filter({hasText:'недоступен'}).waitFor();assert(await page.locator('#save').isDisabled());assert.equal(await page.locator('[name=display_name]').inputValue(),'');
 for(const invalid of ['','not-a-uuid']){calls=[];await open('account-create-specialist.html?id='+invalid);await note().filter({hasText:'Некорректная'}).waitFor();assert(await page.locator('#save').isDisabled());assert.equal(calls.length,0);}
 user=A;
});
await test('missing RPC, rejected network, retry and duplicate address are visible',async()=>{
 await open('account-create-specialist.html');await waitReady();await page.locator('[name=display_name]').fill('Другой Мастер');await page.locator('[name=slug]').fill('ivan-master');await page.locator('[name=profession]').fill('Мастер');await page.locator('#save').click();await note().filter({hasText:'Адрес уже занят'}).waitFor();assert(await page.locator('#save').isEnabled());
 await page.locator('[name=slug]').fill('retry-master');failRPC='create_my_specialist_draft';await page.locator('#save').click();await note().filter({hasText:'временно недоступно'}).waitFor();assert(await page.locator('#save').isEnabled());failRPC=null;
 throwRPC='create_my_specialist_draft';await page.locator('#save').click();await note().filter({hasText:'Не удалось подтвердить'}).waitFor();throwRPC=null;assert(await page.locator('#save').isEnabled());
 slowRPC='create_my_specialist_draft';calls=[];await page.evaluate(()=>{const f=document.querySelector('form');f.dispatchEvent(new Event('submit',{cancelable:true}));f.dispatchEvent(new Event('submit',{cancelable:true}));});await note().filter({hasText:'Изменения сохранены'}).waitFor();assert.equal(calls.filter(x=>x.name==='create_my_specialist_draft').length,1);assert.equal(new URL(page.url()).pathname,'/account-create-specialist.html');slowRPC=null;
});
await test('dashboard read errors are not shown as empty profiles; company failure does not hide specialist',async()=>{
 failRPC='get_my_companies';await open('account-home.html');await page.locator('#status').filter({hasText:'Не удалось загрузить компании'}).waitFor();await page.getByText('Иван Обновлённый',{exact:true}).waitFor();
 failRPC='get_my_specialists';await open('account-home.html');await page.locator('#status').filter({hasText:'Не удалось загрузить специалистов'}).waitFor();assert.equal(await page.getByText('Пока нет профилей').count(),0);failRPC=null;
 for(const rpc of ['get_my_companies','get_my_pending_company_invitations']){throwRPC=rpc;await open('account-home.html');await page.getByText('Иван Обновлённый',{exact:true}).waitFor();await page.locator('#status').filter({hasText:'Не удалось загрузить'}).waitFor();}throwRPC=null;
});
await test('failed edit load disables all fields and cannot overwrite draft',async()=>{
 failRPC='get_my_specialists';await open('account-create-specialist.html?id='+id);await note().filter({hasText:'Не удалось загрузить'}).waitFor();assert(await page.locator('#save').isDisabled());assert(await page.locator('[name=display_name]').isDisabled());failRPC=null;
});
await test('existing company form creates company through exact RPC, then displays in cabinet',async()=>{
 await page.setViewportSize({width:1280,height:900});await open('account-create-company.html');await page.locator('#name').fill('New Company');await page.locator('#slug').fill('new-company');await page.locator('#submit').click();await page.waitForURL('**/account-home.html');await page.getByText('New Company',{exact:true}).waitFor();assert.equal(await page.locator('.company-card .company-avatar svg').count(),1);assert((await page.locator('.specialist-card .specialist-avatar svg').count())>=1);
 const [company]=await db.call(A,'get_my_companies');assert.equal(company.company.website,company.company.public_url);
 await page.getByText('Иван Обновлённый',{exact:true}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});
await test('company editor saves actual SQL, reloads, and keeps specialist independent',async()=>{
 const [row]=await db.call(A,'get_my_companies');const id=row.company.id;
 await open('account-profile.html?company_id='+id);await page.locator('#profile-fields:not([disabled])').waitFor();
 await page.locator('#name').fill('Company Edited');await page.locator('#description').fill('Company description');await page.locator('#save').click();await page.locator('#save-state').filter({hasText:'Изменения сохранены'}).waitFor();
 await page.reload();await page.locator('#profile-fields:not([disabled])').waitFor();assert.equal(await page.locator('#description').inputValue(),'Company description');
 assert.equal((await db.call(A,'get_my_specialists')).find(x=>x.slug==='ivan-master').description,'Новое описание');
});
await test('company sections keep company_id and use upper menu without swipe navigation',async()=>{
 const [row]=await db.call(A,'get_my_companies');const id=row.company.id;
 await page.setViewportSize({width:390,height:844});
 await open('account-branches.html?company_id='+id);await page.getByText('Сохранённых филиалов пока нет',{exact:true}).waitFor();
 await page.locator('#new-name').fill('Test Branch');await fillConfirmedBranchAddress(page);await page.locator('#branch-submit').click();await page.locator('#branches').getByText('Test Branch',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Следующий раздел',exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Предыдущий раздел',exact:true}).count(),0);
 const beforeSwipe=page.url();
 await page.evaluate(()=>{const target=document.querySelector('main');const touch=(x)=>({identifier:1,target,clientX:x,clientY:250});for(const [type,x] of [['touchstart',280],['touchend',70]]){const e=new Event(type,{bubbles:true});Object.defineProperties(e,{touches:{value:type==='touchstart'?[touch(x)]:[]},changedTouches:{value:[touch(x)]}});target.dispatchEvent(e);}});
 assert.equal(page.url(),beforeSwipe);
 assert(await page.locator('main nav[aria-label="Навигация кабинета"]').isHidden());
 await page.locator('main .account-compact-nav-toggle').click();await page.getByRole('navigation',{name:'Разделы кабинета'}).getByRole('link',{name:'Услуги',exact:true}).click();await page.waitForURL('**/account-services.html?company_id='+id);
 await page.locator('#svc-name').fill('Test Service');await page.locator('#svc-submit').click();await page.locator('#services').getByText('Test Service',{exact:true}).waitFor();
 assert.equal(records.locations[0].company_id,id);assert.equal(records.locations[0].location_kind,'branch');assert.equal(records.locations[0].address,'Test Street, 12');assert.equal(records.services[0].company_id,id);
 await open('account-media.html?company_id='+id);await page.locator('#active-company-name').filter({hasText:'Company Edited'}).waitFor();assert.equal(await page.locator('#media-file').count(),1);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=4;return c.toDataURL('image/png').split(',')[1];});
 await page.locator('#media-file').setInputFiles({name:'acceptance.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.locator('#media-state').filter({hasText:'Фотография загружена и опубликована'}).waitFor();assert.equal(records.media[0].company_id,id);
 await open('account-access.html?company_id='+id);await page.locator('#owner-ui').waitFor({state:'visible'});await page.locator('#members').getByText('Владелец',{exact:true}).first().waitFor();
 await open('account-home.html');await page.getByText('Company Edited',{exact:true}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('.company-card .manage-link').click();await page.waitForURL('**/account-services.html?company_id='+id);await page.locator('#services').getByText('Test Service',{exact:true}).waitFor();
});
await test('repeat specialist update keeps one row; logout and external next fail closed',async()=>{
 const before=(await db.call(A,'get_my_specialists')).length;
 for(let i=0;i<2;i++){
  await open('account-create-specialist.html?id='+id);await waitReady();await page.locator('#save').click();await note().filter({hasText:'Изменения сохранены'}).waitFor();assert.equal(new URL(page.url()).searchParams.get('id'),id);
 }
 assert.equal((await db.call(A,'get_my_specialists')).length,before);
 await open('account-home.html');await page.locator('#logout').click();await page.waitForURL('**/account-login.html');assert.equal(user,null);
 user=A;await open('account-login.html?next=https%3A%2F%2Fevil.example');await page.waitForURL('**/account-home.html');
});
assert.deepEqual(errors,[]);console.log(`PASS ${count} browser groups; all external requests blocked; SQL-backed RPC adapter (not hosted Auth/PostgREST)`);
}finally{await browser.close();await db.close();}
