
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
const sdk=String.raw`
const cfg=window.__fixture;
const invitations=[{id:'00000000-0000-4000-8000-000000000011',company_name:'Synthetic Company A',role:'analyst'},{id:'00000000-0000-4000-8000-000000000012',company_name:'Synthetic Company B',role:'manager'}];
const ok={status:200,error:null,data:{status:'accepted',company_id:'00000000-0000-4000-8000-000000000001',role:'analyst'}};
const expired={status:200,error:null,data:{status:'expired'}};
const response=()=>cfg.mode==='expired'?expired:cfg.mode==='false'?{status:200,error:null,data:false}:cfg.mode==='malformed'?{status:200,error:null,data:{status:'accepted'}}:ok;
const auth={getSession:async()=>({data:{session:{user:{id:'00000000-0000-4000-8000-000000000002',email:'synthetic@example.invalid'},access_token:'NOT_A_REAL_TOKEN'}}}),getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-000000000002'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})};
export function createClient(url,key){
 if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong synthetic client target');
 return{auth,rpc:async(name,args)=>{
  if(name==='get_my_pending_company_invitations')return {data:sessionStorage.getItem('mock.completed')?[]:invitations,error:null};
  if(name==='get_my_companies'||name==='get_my_specialists')return{data:[],error:null};
  if(name==='accept_my_company_invitation'||name==='decline_my_company_invitation'||name==='accept_company_access_invitation'){
   const calls=JSON.parse(sessionStorage.getItem('mock.calls')||'[]');calls.push({name,args});sessionStorage.setItem('mock.calls',JSON.stringify(calls));
   if(cfg.mode==='hold')await new Promise(resolve=>window.__release=resolve);
   const r=response();
   if(cfg.mode!=='malformed')sessionStorage.setItem('mock.completed','1');
   return r;
  }
  return{data:[],error:null};
 }};
}
`;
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
const desktop={width:1280,height:800},mobile={width:390,height:844};
try{
 await scenario('desktop invitation single-flight across cards','hold',desktop,async(p,d,calls)=>{
  await p.goto(origin+'/account-home.html');
  await p.locator('[data-accept]').first().waitFor();
  await p.locator('[data-accept]').first().click();
  await p.waitForFunction(()=>typeof window.__release==='function');
  assert.equal(await p.locator('[data-accept]:disabled,[data-decline]:disabled').count(),4);
  await p.locator('[data-decline]').last().evaluate(b=>b.click());
  assert.equal((await calls()).length,1);
  await p.evaluate(()=>window.__release());
  await p.waitForFunction(()=>sessionStorage.getItem('mock.completed')==='1'&&!document.querySelector('[data-accept]'));
  assert.equal((await calls()).length,1);assert.equal(d.length,0);
 });
 await scenario('mobile cabinet expired invitation refreshes with warning','expired',mobile,async(p,d,calls)=>{
  await p.goto(origin+'/account-home.html');await p.locator('[data-accept]').first().click();
  await p.waitForFunction(()=>sessionStorage.getItem('mock.completed')==='1'&&!document.querySelector('[data-accept]'));
  assert.match(d[0],/Срок приглашения истёк/);assert.equal((await calls()).length,1);
 });
 await scenario('mobile decline false shows unavailable','false',mobile,async(p,d,calls)=>{
  await p.goto(origin+'/account-home.html');await p.locator('[data-decline]').first().click();
  await p.waitForFunction(()=>sessionStorage.getItem('mock.completed')==='1'&&!document.querySelector('[data-accept]'));
  assert.match(d[0],/уже недоступно/);assert.equal((await calls())[0].name,'decline_my_company_invitation');
 });
 await scenario('mobile token expired no false success or redirect','expired',mobile,async(p,d,calls)=>{
  await p.goto(origin+'/account-access.html?invite=synthetic-token');
  await p.locator('#accept').click();
  await p.waitForFunction(()=>document.querySelector('#accept-status').textContent.includes('Срок приглашения истёк'));
  await p.waitForTimeout(1400);
  assert.match(p.url(),/account-access\.html/);assert.equal(await p.locator('#accept').isDisabled(),true);
  assert.equal((await calls()).length,1);
 });
 await scenario('desktop malformed token remains locked and no redirect','malformed',desktop,async(p,d,calls)=>{
  await p.goto(origin+'/account-access.html?invite=synthetic-token');await p.locator('#accept').click();
  await p.waitForFunction(()=>document.querySelector('#accept-status').textContent.includes('Результат не подтверждён'));
  await p.waitForTimeout(1400);
  assert.match(p.url(),/account-access\.html/);assert.equal(await p.locator('#accept').isDisabled(),true);
  assert.equal((await calls()).length,1);
 });
 await scenario('desktop valid token reaches cabinet','accepted',desktop,async(p,d,calls)=>{
  await p.goto(origin+'/account-access.html?invite=synthetic-token');await p.locator('#accept').click();
  await p.waitForURL(origin+'/account-home.html');
  assert.equal((await calls()).length,1);
 });
 console.log('TOTAL '+passed+'/6 browser UI mock scenarios PASS; blocked external requests '+external.length+'; origins '+JSON.stringify([...new Set(external)]));
}finally{await browser.close()}
