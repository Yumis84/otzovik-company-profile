
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const root='C:\\Users\\Yumis\\otzovik-preview-build-45faea04';
const zip=root+'\\cabinet-combined-6a55e05d-REVIEW-OFFLINE-ONLY.zip';
assert.equal(createHash('sha256').update(readFileSync(zip)).digest('hex'),'8dc670aa636aed2c2556a4eff87a544c8ab11c7908754a70fb1b712023a8ea29');
const assets=JSON.parse(execFileSync('python',['-c','import zipfile,base64,json,sys; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in z.namelist()}))',zip],{maxBuffer:4000000}).toString());
const require=createRequire(root+'\\source\\package.json');
const {chromium}=require('playwright');
const origin='https://otzovik-review.invalid';
const sdk="\nconst cfg=window.__fixture,A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',S='00000000-0000-4000-8000-000000000003',T='00000000-0000-4000-8000-000000000004';\nconst st=window.__companyTest??={calls:[],companies:[{id:A,name:'Company A',slug:'a',description:'Original A',city:'City A',website:null},{id:B,name:'Company B',slug:'b',description:'Original B',city:'City B',website:null}],services:[{id:S,company_id:B,name:'Synthetic first',category:'Test',description:'Original',status:'published'},{id:T,company_id:B,name:'Synthetic second',status:'published'}],published:'unknown'};\nconst role=cfg.mode==='analyst'?'analyst':'owner',verification_status=cfg.mode==='unverified'?'pending':'verified';\nconst ok=data=>({data:structuredClone(data),error:null}),err=message=>({data:null,error:{message}});\nexport function createClient(url,key){if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong target');\n return{auth:{getSession:async()=>ok({session:{user:{id:A},access_token:'NOT_REAL'}})},from(){const q={select(){return q},eq(){return q},limit(){return q},maybeSingle(){return Promise.resolve(ok(null))},then(resolve){resolve(ok([]))}};return q},rpc:async(name,args)=>{\n st.calls.push({name,args});\n if(name==='get_my_companies')return ok(st.companies.map(company=>({company,membership:{role,verification_status}})));\n if(name==='get_my_company_services')return ok(st.services.filter(x=>x.company_id===args.p_company_id));\n if(name==='get_my_company_publication_status')return ok({company_id:args.p_company_id,status:st.published,public_url:st.published==='published'?'https://example.invalid/company-b':null});\n if(name==='get_public_company_profile_v2')return ok({locations:[],services:[]});\n if(name==='update_my_company_profile'){\n  if(cfg.mode==='profile-hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='profile-deny')return err('verified_owner_or_admin_required');\n  if(cfg.mode==='profile-malformed')return ok({company:{id:A,name:'Wrong company'}});\n  const c=st.companies.find(c=>c.id===args.p_company_id);for(const k of ['name','description','website','phone','city','email'])c[k]=args['p_'+k];return ok({company:c});\n }\n if(name==='request_my_company_publication'){st.published='queued';return ok({company_id:args.p_company_id,status:'queued'})}\n if(name==='create_my_company_service'||name==='update_my_company_service'){\n  if(cfg.mode==='service-deny'||role==='analyst')return err('verified_owner_or_admin_required');\n  if(cfg.mode==='service-malformed')return ok(null);\n  const c={id:args.p_service_id||'00000000-0000-4000-8000-000000000005',company_id:args.p_company_id,name:args.p_name,category:args.p_category,description:args.p_description,status:'published'};st.services=st.services.filter(x=>x.id!==c.id);st.services.push(c);return ok(c);\n }\n if(name==='manage_my_company_service'){\n  if(cfg.mode==='service-race')await new Promise(r=>{(window.__releases??=[]).push(r)});\n  if(role==='analyst')return err('verified_owner_or_admin_required');\n  if(args.p_action==='delete')st.services=st.services.filter(x=>x.id!==args.p_service_id);\n  else st.services.find(x=>x.id===args.p_service_id).status=args.p_action==='archive'?'archived':'published';\n  return ok(true);\n }\n throw Error('unexpected RPC '+name);\n }};\n}\n";
const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND']});
let passed=0;
const external=[];
async function scenario(name,mode,viewport,run){
 const ctx=await browser.newContext({viewport,offline:true,serviceWorkers:'block',acceptDownloads:false});
 try{
  await ctx.addInitScript(cfg=>{window.__fixture=cfg;},{mode});
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){external.push(url.origin);return route.abort('blockedbyclient')}
   const n=url.pathname.slice(1);
   if(n==='staging-sdk.js')return route.fulfill({status:200,contentType:'text/javascript',body:sdk});
   if(!Object.hasOwn(assets,n))return route.fulfill({status:404,body:'not found'});
   const mime=n.endsWith('.html')?'text/html; charset=utf-8':n.endsWith('.css')?'text/css; charset=utf-8':n.endsWith('.js')?'text/javascript; charset=utf-8':'text/plain';
   return route.fulfill({status:200,contentType:mime,body:Buffer.from(assets[n],'base64')});
  });
  const page=await ctx.newPage(),errors=[],dialogs=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss()});
  const calls=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('mock.calls')||'[]'));
  await run(page,dialogs,calls);
  assert.deepEqual(errors,[],name+' page errors');
  console.log('PASS '+name);passed++;
 }finally{await ctx.close()}
}

const desktop={width:1280,height:800},mobile={width:390,height:844},B='00000000-0000-4000-8000-000000000002';
const calls=(p,name)=>p.evaluate(name=>window.__companyTest.calls.filter(x=>x.name===name),name);
const status=(p,selector,s)=>p.waitForFunction(([selector,s])=>document.querySelector(selector).textContent.includes(s),[selector,s]);
async function setup(p,section){await p.goto(origin+'/account-'+section+'.html?company_id='+B);await p.waitForFunction(()=>document.querySelector('#active-company-name')?.textContent==='Company B');if(section==='services')await p.locator('[data-service-id]').first().waitFor();else await status(p,'#data-state','Защищено')}
const saveP='update_my_company_profile',saveS='create_my_company_service',editS='update_my_company_service',manage='manage_my_company_service';
let reproduced=0;
try{
 await scenario('company B profile saves only B','profile-success',desktop,async p=>{await setup(p,'profile');await p.locator('#description').fill('Edited B');await p.locator('#save').click();await status(p,'#save-state','Изменения сохранены');const a=await calls(p,saveP);assert.equal(a[0].args.p_company_id,B);assert.equal(await p.locator('#name').inputValue(),'Company B');assert.equal(await p.locator('#save').isDisabled(),true)});
 await scenario('profile denied retains edit','profile-deny',mobile,async p=>{await setup(p,'profile');await p.locator('#description').fill('Retained draft');await p.locator('#save').click();await status(p,'#save-state','Недостаточно прав');assert.equal(await p.locator('#description').inputValue(),'Retained draft')});
 await scenario('profile rejects wrong-company acknowledgement','profile-malformed',desktop,async p=>{await setup(p,'profile');await p.locator('#description').fill('Retained draft');await p.locator('#save').click();await status(p,'#save-state','Сервер не подтвердил');assert.equal(await p.locator('#name').inputValue(),'Company B');assert.equal(await p.locator('#description').inputValue(),'Retained draft')});
 await scenario('profile duplicate submit blocked','profile-hold',mobile,async p=>{await setup(p,'profile');await p.locator('#description').fill('Edited B');await p.locator('#save').click();await p.waitForFunction(()=>typeof window.__release==='function');await p.evaluate(()=>document.querySelector('#profile-form').requestSubmit());assert.equal((await calls(p,saveP)).length,1);await p.evaluate(()=>window.__release());await status(p,'#save-state','Изменения сохранены')});
 await scenario('publication queued does not show public URL','publication',desktop,async p=>{await setup(p,'profile');await p.locator('#publish-company').click();await status(p,'#publication-state','в очереди');assert.equal(await p.locator('#public-profile-link').getAttribute('href'),null);assert.equal(await p.locator('#publish-company').isDisabled(),true);assert.equal((await calls(p,'request_my_company_publication'))[0].args.p_company_id,B)});
 await scenario('service create and edit scoped B','service-success',desktop,async p=>{await setup(p,'services');await p.locator('#svc-name').fill('New B service');await p.locator('#svc-submit').click();await status(p,'#svc-state','Услуга сохранена');const card=p.locator('article[data-service-id]').filter({hasText:'New B service'});await card.getByRole('button',{name:'Редактировать'}).click();await p.locator('#svc-name').fill('Updated B service');await p.locator('#svc-submit').click();await p.getByRole('heading',{name:'Updated B service'}).waitFor();assert.equal((await calls(p,saveS))[0].args.p_company_id,B);assert.equal((await calls(p,editS))[0].args.p_company_id,B)});
 await scenario('service denied retains form','service-deny',mobile,async p=>{await setup(p,'services');await p.locator('#svc-name').fill('Retained B');await p.locator('#svc-submit').click();await status(p,'#svc-state','только подтверждённый');assert.equal(await p.locator('#svc-name').inputValue(),'Retained B')});
 await scenario('REPRO service null create response reported success','service-malformed',desktop,async p=>{await setup(p,'services');await p.locator('#svc-name').fill('Not persisted');await p.locator('#svc-submit').click();await status(p,'#svc-state','Услуга сохранена');assert.equal(await p.locator('#svc-name').inputValue(),'');assert.equal(await p.getByRole('heading',{name:'Not persisted'}).count(),0);reproduced++});
 await scenario('REPRO analyst sees enabled mutation controls','analyst',mobile,async p=>{await setup(p,'services');await p.locator('#svc-name').fill('Forbidden service');assert.equal(await p.locator('#svc-submit').isDisabled(),false);assert.equal(await p.locator('[data-action=delete]').first().isDisabled(),false);reproduced++});
 await scenario('REPRO unverified owner profile edit controls enabled','unverified',desktop,async p=>{await setup(p,'profile');await p.locator('#description').fill('Forbidden profile edit');assert.equal(await p.locator('#save').isDisabled(),false);assert.equal(await p.locator('#publish-company').isVisible(),false);reproduced++});
 await scenario('REPRO service list mutations overlap','service-race',desktop,async p=>{await setup(p,'services');p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('[data-action=archive]').first().click();await p.waitForFunction(()=>window.__releases?.length===1);await p.locator('[data-action=delete]').last().click();await p.waitForFunction(()=>window.__releases?.length===2);assert.equal((await calls(p,manage)).length,2);await p.evaluate(()=>window.__releases.forEach(r=>r()));reproduced++});
 console.log('TOTAL '+(passed-reproduced)+'/7 expected behavior PASS; '+reproduced+'/4 defect reproductions; blocked external requests '+external.length);
}finally{await browser.close()}
