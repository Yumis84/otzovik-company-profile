
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const root='C:\\Users\\Yumis\\otzovik-preview-build-45faea04';
const zip=root+'\\cabinet-combined-v4-5abebef-REVIEW-OFFLINE-ONLY.zip';
assert.equal(createHash('sha256').update(readFileSync(zip)).digest('hex'),'6e14922d6073645d2ebeebbeef48dfd2cddf61c2d1393622f492d600389f3468');
const assets=JSON.parse(execFileSync('python',['-c','import zipfile,base64,json,sys; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in z.namelist()}))',zip],{maxBuffer:4000000}).toString());
const require=createRequire(root+'\\source\\package.json');
const {chromium}=require('playwright');
const origin='https://otzovik-review.invalid';
const sdk="\nconst cfg=window.__fixture,A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',R='00000000-0000-4000-8000-000000000003',T='00000000-0000-4000-8000-000000000004',Q='00000000-0000-4000-8000-000000000005';\nconst st=window.__contentTest??={calls:[],reviews:[{id:R,author:'Synthetic reviewer one',rating:5,body:'Synthetic review one'},{id:T,author:'Synthetic reviewer two',rating:3,body:'Synthetic review two'}],qna:[],sources:[],reads:0};\nconst ok=data=>({data:structuredClone(data),error:null}),err=message=>({data:null,error:{code:'42501',message}});\nconst role=cfg.mode==='analyst'?'analyst':'owner';\nconst rows=[A,B].map((id,i)=>({company:{id,name:'Company '+(i?'B':'A'),slug:i?'b':'a',city:'Synthetic city'},membership:{role,verification_status:cfg.mode==='unverified'?'pending':'verified'}}));\nexport function createClient(url,key){if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong synthetic target');\n return{auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),getSession:async()=>({data:{session:{user:{id:A,email:'synthetic@example.invalid'},access_token:'NOT_REAL'}},error:null})},from(table){const q={select(){return q},eq(k,v){st.calls.push({name:'table:'+table,args:{key:k,value:v}});return q},limit(){return q},maybeSingle(){return Promise.resolve(ok(null))},then(resolve){resolve(ok([]))}};return q},rpc:async(name,args)=>{\n st.calls.push({name,args});\n if(name==='get_my_companies')return ok(rows);\n if(name==='get_my_company_client_content'){st.reads++;if(cfg.mode==='load-failure'||(cfg.mode==='refresh-failure'&&st.reads>1))return err('Synthetic content unavailable');return ok({role,reviews:st.reviews,questions_answers:st.qna})}\n if(name==='respond_to_my_company_review'){\n  if(cfg.mode==='hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='null')return ok(null);if(cfg.mode==='deny')return err('Denied');\n  st.reviews.find(r=>r.id===args.p_review_id).company_response={statement:args.p_statement};\n  return ok({id:Q,review_id:args.p_review_id,status:'published',role});\n }\n if(name==='upsert_my_company_question_answer'){\n  if(cfg.mode==='hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='null')return ok(null);if(cfg.mode==='deny')return err('Denied');\n  st.qna.push({id:Q,question:args.p_question,answer:args.p_answer,status:args.p_publish?'published':'draft'});return ok({id:Q,status:args.p_publish?'published':'draft',role});\n }\n if(name==='get_my_company_review_sources'){st.reads++;if(cfg.mode==='refresh-failure'&&st.reads>1)return err('Refresh denied');return ok(st.sources)}\n if(name==='add_my_company_review_source'){\n  if(cfg.mode==='hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='null')return ok(null);if(cfg.mode==='deny')return err('Denied');\n  const row={id:Q,company_id:args.p_company_id,name:args.p_name,profile_url:args.p_profile_url,status:'draft',duplicate:false,reactivated:false};st.sources=[row];return ok(row);\n }\n if(name==='archive_my_company_review_source'){st.sources=[];return ok({id:args.p_source_id,company_id:args.p_company_id,status:'archived'})}\n throw Error('unexpected RPC '+name);\n }};\n}\n";
const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND']});
let passed=0;
const external=[];
async function scenario(name,mode,viewport,run){
 const ctx=await browser.newContext({viewport,offline:true,serviceWorkers:'block',acceptDownloads:false});
 try{
  await ctx.addInitScript(cfg=>{window.__fixture=cfg;if(location.origin==='https://otzovik-review.invalid')localStorage.setItem('otzovik_active_company_id','00000000-0000-4000-8000-000000000001');},{mode});
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){external.push(url.origin);return route.abort('blockedbyclient')}
   const n=url.pathname.slice(1);
   if(n==='staging-sdk.js')return route.fulfill({status:200,contentType:'text/javascript',body:sdk});
   if(!Object.hasOwn(assets,n))return route.fulfill({status:404,body:'not found'});
   const mime=n.endsWith('.html')?'text/html; charset=utf-8':n.endsWith('.css')?'text/css; charset=utf-8':n.endsWith('.js')?'text/javascript; charset=utf-8':'text/plain';
   return route.fulfill({status:200,contentType:mime,body:Buffer.from(assets[n],'base64')});
  });
  const page=await ctx.newPage(),errors=[],dialogs=[];page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss()});
  const calls=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('mock.calls')||'[]'));
  await run(page,dialogs,calls);
  assert.deepEqual(errors,[],name+' page errors');
  console.log('PASS '+name);passed++;
 }finally{await ctx.close()}
}

const desktop={width:1280,height:800},mobile={width:390,height:844},A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',Z='00000000-0000-4000-8000-000000000099',R='00000000-0000-4000-8000-000000000003',T='00000000-0000-4000-8000-000000000004';
const calls=(p,name)=>p.evaluate(name=>window.__contentTest.calls.filter(x=>!name||x.name===name),name);
const status=(p,selector,s)=>p.waitForFunction(([selector,s])=>document.querySelector(selector)?.textContent.includes(s),[selector,s]);
const open=(p,section,id=B)=>p.goto(origin+'/account-'+section+'.html?company_id='+id);
const review='respond_to_my_company_review',qna='upsert_my_company_question_answer',source='add_my_company_review_source',content='get_my_company_client_content';
async function ready(p,section){await open(p,section);await status(p,'#active-company-name','Company B');if(section==='reviews')await status(p,'#native-rating','4.0');if(section==='qna')await p.waitForFunction(()=>document.querySelector('#qna-list').textContent.includes('Вопросов пока нет')||document.querySelector('#qna-list').textContent.includes('Не удалось'));if(section==='sources')await status(p,'#source-list','Источники ещё не добавлены')}
async function fillReview(p){await p.locator('#review-select').selectOption(R);await p.locator('#response-text').fill('Synthetic official response')}
async function fillQna(p){await p.locator('#q').fill('Synthetic question?');await p.locator('#a').fill('Synthetic answer.')}
async function fillSource(p){await p.locator('#source-url').fill('https://example.invalid/listing')}
let failed=0,attempted=0;
async function check(...args){attempted++;try{await scenario(...args)}catch(e){failed++;console.log('FAIL '+args[0]+': '+e.message.slice(0,800))}}
try{
 for(const section of (process.argv.includes('--notifications-only')?['notifications']:['reviews','qna','sources','branches','billing','analytics','ai-assistant','services','media','profile','notifications'])){
  for(const id of [Z,''])await check(section+' rejects '+(id?'inaccessible':'empty')+' explicit company','success',mobile,async p=>{
   await open(p,section,id);await status(p,'#active-company-name','Нет доступа к выбранной компании');await p.waitForLoadState('load');
   await p.waitForTimeout(100);
   const scoped=(await calls(p)).filter(c=>c.name!=='get_my_companies');assert.deepEqual(scoped,[],JSON.stringify(scoped));
   assert.equal(new URL(p.url()).searchParams.get('company_id'),id);
   assert.equal(await p.evaluate(()=>localStorage.getItem('otzovik_active_company_id')),A);
  });
 }
 if(!process.argv.includes('--notifications-only')){
 await check('review valid B and confirmed response','success',desktop,async p=>{await ready(p,'reviews');await fillReview(p);await p.locator('#response-submit').click();await status(p,'#response-state','сохранён');await status(p,'#review-state','Synthetic official response');assert.equal((await calls(p,review))[0].args.p_company_id,B);assert.equal(await p.locator('#response-text').inputValue(),'')});
 await check('review ambiguous retains draft and locks','null',mobile,async p=>{await ready(p,'reviews');await fillReview(p);await p.locator('#response-submit').click();await status(p,'#response-state','не подтверждён');assert.equal(await p.locator('#response-text').inputValue(),'Synthetic official response');assert.equal(await p.locator('#review-select').isDisabled(),true);assert.equal(await p.locator('#response-submit').isDisabled(),true)});
 await check('review single flight across selection','hold',desktop,async p=>{await ready(p,'reviews');await fillReview(p);await p.locator('#response-submit').click();await p.waitForFunction(()=>typeof window.__release==='function');assert.equal(await p.locator('#review-select').isDisabled(),true);await p.evaluate(()=>document.querySelector('#response-submit').dispatchEvent(new MouseEvent('click',{bubbles:true})));assert.equal((await calls(p,review)).length,1);await p.evaluate(()=>window.__release());await status(p,'#response-state','сохранён')});
 await check('review denied retains draft','deny',mobile,async p=>{await ready(p,'reviews');await fillReview(p);await p.locator('#response-submit').click();await status(p,'#response-state','Denied');assert.equal(await p.locator('#response-text').inputValue(),'Synthetic official response');assert.equal(await p.locator('#response-submit').isDisabled(),false)});
 await check('review analyst cannot respond','analyst',desktop,async p=>{await ready(p,'reviews');await p.locator('#review-select').selectOption(R);assert.equal(await p.locator('#response-submit').isDisabled(),true);assert.equal((await calls(p,review)).length,0)});
 await check('Q&A save draft B','success',desktop,async p=>{await ready(p,'qna');await fillQna(p);await p.locator('#publish').uncheck();await p.locator('#save').click();await status(p,'#state','Черновик сохранён');await status(p,'#qna-list','Synthetic question?');assert.equal((await calls(p,qna))[0].args.p_company_id,B);assert.equal((await calls(p,qna))[0].args.p_publish,false)});
 await check('Q&A null retains draft','null',mobile,async p=>{await ready(p,'qna');await fillQna(p);await p.locator('#save').click();await status(p,'#state','не подтверждён');assert.equal(await p.locator('#q').inputValue(),'Synthetic question?');assert.equal(await p.locator('#save').isDisabled(),true)});
 await check('Q&A load failure disables mutation','load-failure',mobile,async p=>{await ready(p,'qna');assert.equal(await p.locator('#save').isDisabled(),true);assert.equal((await calls(p,qna)).length,0)});
 await check('Q&A acknowledged but list stale locks','refresh-failure',desktop,async p=>{await ready(p,'qna');await fillQna(p);await p.locator('#save').click();await status(p,'#state','Список не обновился');assert.equal(await p.locator('#save').isDisabled(),true);assert.equal((await calls(p,qna)).length,1)});
 await check('sources add and archive B','success',desktop,async p=>{await ready(p,'sources');await fillSource(p);await p.locator('button[type=submit]').click();await status(p,'#source-list','example.invalid/listing');p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('[data-remove]').click();await status(p,'#source-list','Источники ещё не добавлены');assert.equal((await calls(p,source))[0].args.p_company_id,B);assert.equal((await calls(p,'archive_my_company_review_source'))[0].args.p_company_id,B)});
 await check('sources null retains URL and locks','null',mobile,async p=>{await ready(p,'sources');await fillSource(p);await p.locator('button[type=submit]').click();await status(p,'#form-state','не подтверждён');assert.equal(await p.locator('#source-url').inputValue(),'https://example.invalid/listing');assert.equal(await p.locator('button[type=submit]').isDisabled(),true)});
 await check('sources double submit blocked','hold',desktop,async p=>{await ready(p,'sources');await fillSource(p);await p.locator('button[type=submit]').click();await p.waitForFunction(()=>typeof window.__release==='function');await p.evaluate(()=>document.querySelector('#source-form').requestSubmit());assert.equal((await calls(p,source)).length,1);await p.evaluate(()=>window.__release());await status(p,'#form-state','Источник сохранён')});
 await check('sources credential URL rejected','success',mobile,async p=>{await ready(p,'sources');await p.locator('#source-url').fill('https://user:pass@example.invalid/');await p.locator('button[type=submit]').click();await status(p,'#form-state','HTTPS-ссылку');assert.equal((await calls(p,source)).length,0)});
 await check('sources analyst cannot mutate','analyst',mobile,async p=>{await ready(p,'sources');assert.equal(await p.locator('button[type=submit]').isDisabled(),true);assert.equal((await calls(p,source)).length,0)});
 }
 console.log('TOTAL '+passed+'/'+attempted+' PASS, '+failed+' FAIL; external requests '+external.length+'; origins '+JSON.stringify([...new Set(external)]));assert.equal(external.length,0);assert.equal(failed,0);
}finally{await browser.close()}
