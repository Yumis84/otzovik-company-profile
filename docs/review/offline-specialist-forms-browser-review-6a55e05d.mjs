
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
const sdk="\nconst cfg=window.__fixture,id='00000000-0000-4000-8000-000000000001',uid='00000000-0000-4000-8000-000000000002';\nconst st=window.__forms??={calls:[],rows:[],settings:{version:1,phone:null,email:null,website:null,service_area:null,qualifications:null,work_formats:[]},channels:{version:1,channels:[]},failList:false,failSettings:false,attempt:0,channelAttempt:0};\nconst ok=data=>({data:structuredClone(data),error:null}),err=(code,message)=>({data:null,error:{code,message}});\nexport function createClient(url,key){if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong synthetic target');\n return{auth:{getSession:async()=>ok({session:{user:{id:uid},access_token:'NOT_REAL'}})},rpc:async(name,args)=>{\n st.calls.push({name,args});\n if(name==='get_my_specialists')return ok([{id,profile_status:'draft',display_name:'Synthetic specialist'}]);\n if(name==='get_my_specialist_services'){if(st.failList){st.failList=false;return err('PGRST202','synthetic list failure')}return ok(st.rows)}\n if(name==='save_my_specialist_service'){\n  st.attempt++;\n  if(cfg.mode==='service-hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='service-conflict'&&st.attempt===1)return err('40001','conflict');\n  const prev=st.rows.find(r=>r.id===args.p_service_id);\n  if(prev&&prev.version!==args.p_version)return err('40001','wrong version');\n  const row={id:args.p_service_id,version:(prev?.version||0)+1,name:args.p_name,description:args.p_description,price_from:args.p_price_from,price_to:args.p_price_to,currency:args.p_currency,duration_minutes:args.p_duration_minutes,is_active:args.p_is_active};\n  st.rows=st.rows.filter(r=>r.id!==row.id);st.rows.push(row);\n  if(cfg.mode==='service-refresh')st.failList=true;\n  return ok(row);\n }\n if(name==='delete_my_specialist_service'){const row=st.rows.find(r=>r.id===args.p_service_id);if(row?.version!==args.p_version)return err('40001','wrong version');st.rows=st.rows.filter(r=>r.id!==args.p_service_id);return ok(true)}\n if(name==='get_my_specialist_settings'){if(st.failSettings)return err('PGRST202','readback failed');return ok(st.settings)}\n if(name==='list_my_specialist_channels'){if(cfg.mode==='channels-unavailable')return err('PGRST202','channels unavailable');return ok(st.channels)}\n if(name==='save_my_specialist_settings'){\n  st.attempt++;\n  if(args.p_version!==st.settings.version)return err('40001','wrong version');\n  if(cfg.mode==='contacts-hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='contacts-conflict')return err('40001','conflict');\n  if(cfg.mode==='contacts-uncertain'){st.failSettings=true;return err('PGRST202','uncertain')}\n  for(const k of ['phone','email','website','service_area','qualifications','work_formats'])st.settings[k]=args['p_'+k];\n  st.settings.version++;\n  if(cfg.mode==='contacts-reconcile')return err('PGRST202','lost acknowledgement');\n  return ok(st.settings);\n }\n if(name==='save_my_specialist_channels'){\n  st.channelAttempt++;\n  if(cfg.mode==='channels-partial'&&st.channelAttempt===1)return err('40001','conflict');\n  if(args.p_version!==st.channels.version)return err('40001','wrong version');\n  st.channels={version:st.channels.version+1,channels:structuredClone(args.p_channels)};return ok(st.channels);\n }\n throw Error('unexpected RPC '+name);\n }};\n}\n";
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

const desktop={width:1280,height:800},mobile={width:390,height:844},id='00000000-0000-4000-8000-000000000001';
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#status').textContent.includes(s),s);
const calls=(p,name)=>p.evaluate(name=>window.__forms.calls.filter(x=>x.name===name),name);
async function setup(p,section){await p.goto(origin+'/account-specialist-'+section+'.html?id='+id);await p.waitForFunction(()=>!document.querySelector('#fields').disabled);}
async function service(p){await p.locator('#name').fill('Synthetic repair');await p.locator('#description').fill('Synthetic description');await p.locator('#price-from').fill('100');await p.locator('#price-to').fill('200');await p.locator('#duration').fill('30')}
async function contacts(p){await p.locator('#email').fill('synthetic@example.invalid');await p.locator('#website').fill('https://example.invalid');await p.locator('#area').fill('Synthetic area');await p.locator('[name=format][value=online]').check();await p.locator('[data-kind=telegram]').fill('@synthetic_test')}
const saveS='save_my_specialist_service',saveC='save_my_specialist_settings',saveCh='save_my_specialist_channels';
try{
 await scenario('service create edit versioned delete','service-success',desktop,async p=>{
  await setup(p,'services');await service(p);await p.locator('#save').click();await status(p,'Услуга сохранена');await p.locator('#items article').waitFor();
  await p.getByRole('button',{name:'Изменить',exact:true}).click();await p.locator('#name').fill('Updated synthetic repair');await p.locator('#save').click();await status(p,'Услуга сохранена');
  await p.getByRole('heading',{name:'Updated synthetic repair'}).waitFor();const a=await calls(p,saveS);assert.equal(a.length,2);assert.equal(a[0].args.p_service_id,a[1].args.p_service_id);assert.equal(a[1].args.p_version,1);
  p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.getByRole('button',{name:'Удалить',exact:true}).click();await status(p,'Услуга удалена');assert.equal((await calls(p,'delete_my_specialist_service'))[0].args.p_version,2);assert.equal(await p.locator('#items article').count(),0);
 });
 await scenario('service invalid price range prevents write','service-invalid',mobile,async p=>{await setup(p,'services');await service(p);await p.locator('#price-to').fill('10');await p.locator('#save').click();await status(p,'Стоимость «до» не может');assert.equal((await calls(p,saveS)).length,0)});
 await scenario('service duplicate save prevented','service-hold',mobile,async p=>{await setup(p,'services');await service(p);await p.locator('#save').click();await p.waitForFunction(()=>typeof window.__release==='function');await p.evaluate(()=>document.querySelector('#service-form').requestSubmit());assert.equal((await calls(p,saveS)).length,1);await p.evaluate(()=>window.__release());await status(p,'Услуга сохранена')});
 await scenario('service conflict retains data and UUID','service-conflict',desktop,async p=>{await setup(p,'services');await service(p);await p.locator('#save').click();await status(p,'Данные уже изменились');assert.equal(await p.locator('#name').inputValue(),'Synthetic repair');await p.locator('#save').click();await status(p,'Услуга сохранена');const a=await calls(p,saveS);assert.equal(a[0].args.p_service_id,a[1].args.p_service_id)});
 await scenario('service refresh retry does not resave','service-refresh',mobile,async p=>{await setup(p,'services');await service(p);await p.locator('#save').click();await status(p,'Не удалось обновить список');assert.equal(await p.locator('#save').isDisabled(),true);await p.locator('#retry-services').click();await p.waitForFunction(()=>!document.querySelector('#fields').disabled);assert.equal((await calls(p,saveS)).length,1);assert.equal(await p.locator('#name').inputValue(),'')});
 await scenario('contacts and channel save versions','contacts-success',desktop,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await status(p,'Контакты сохранены');const a=await calls(p,saveC),b=await calls(p,saveCh);assert.equal(a[0].args.p_version,1);assert.equal(a[0].args.p_email,'synthetic@example.invalid');assert.deepEqual(a[0].args.p_work_formats,['online']);assert.equal(b[0].args.p_channels[0].kind,'telegram');assert.equal(b[0].args.p_channels[0].is_public,false)});
 await scenario('invalid website prevents both writes','contacts-invalid',mobile,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#website').fill('http://example.invalid');await p.locator('#save').click();await status(p,'Сайт:');assert.equal((await calls(p,saveC)).length,0);assert.equal((await calls(p,saveCh)).length,0)});
 await scenario('contacts duplicate submit blocked','contacts-hold',mobile,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await p.waitForFunction(()=>typeof window.__release==='function');await p.evaluate(()=>document.querySelector('#contacts-form').requestSubmit());assert.equal((await calls(p,saveC)).length,1);await p.evaluate(()=>window.__release());await status(p,'Контакты сохранены')});
 await scenario('contacts conflict retains user entry','contacts-conflict',desktop,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await status(p,'Контакты не сохранены');assert.equal(await p.locator('#email').inputValue(),'synthetic@example.invalid');assert.equal((await calls(p,saveCh)).length,0)});
 await scenario('contacts uncertain readback locks form','contacts-uncertain',mobile,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await status(p,'Не удалось проверить результат сохранения');assert.equal(await p.locator('#save').isDisabled(),true);assert.equal((await calls(p,saveCh)).length,0)});
 await scenario('lost settings acknowledgement reconciles by readback','contacts-reconcile',desktop,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await status(p,'Контакты сохранены');assert.equal((await calls(p,saveC)).length,1);assert.equal((await calls(p,'get_my_specialist_settings')).length,2)});
 await scenario('partial contact save retries channels only','channels-partial',mobile,async p=>{await setup(p,'contacts');await contacts(p);await p.locator('#save').click();await status(p,'Основные поля сохранены, но мессенджеры');await p.locator('#save').click();await status(p,'Контакты сохранены');assert.equal((await calls(p,saveC)).length,1);assert.equal((await calls(p,saveCh)).length,2)});
 await scenario('unavailable channels do not block basic settings','channels-unavailable',desktop,async p=>{await setup(p,'contacts');await p.locator('#email').fill('synthetic@example.invalid');await p.locator('#save').click();await status(p,'Мессенджеры и соцсети недоступны и не изменены');assert.equal((await calls(p,saveC)).length,1);assert.equal((await calls(p,saveCh)).length,0)});
 console.log('TOTAL '+passed+'/13 browser specialist forms mock scenarios PASS; blocked external requests '+external.length+'; origins '+JSON.stringify([...new Set(external)]));
}finally{await browser.close()}
