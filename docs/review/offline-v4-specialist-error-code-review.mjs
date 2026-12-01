
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const root='C:\\Users\\Yumis\\otzovik-preview-build-45faea04';
const zip=root+'\\cabinet-combined-v4-5abebef-REVIEW-OFFLINE-ONLY.zip';
assert.equal(createHash('sha256').update(readFileSync(zip)).digest('hex'),'6e14922d6073645d2ebeebbeef48dfd2cddf61c2d1393622f492d600389f3468');
const assets=JSON.parse(execFileSync('python',['-c','import zipfile,base64,json,sys; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in z.namelist()}))',zip],{maxBuffer:4000000}).toString());
// Review-only exact overlay. No archive or runtime files changed.
const patch={file:'account-specialist-upload.js',baseBlob:'6b404697eedefee8b864afeba105ad8821e3d893',before:"{reservationReleased:detail?.reservation_released===true}",after:"{reservationReleased:detail?.reservation_released===true,code:typeof detail?.code==='string'?detail.code:undefined}"};
const original=Buffer.from(assets[patch.file],'base64').toString('utf8');
assert.equal(original.split(patch.before).length,2);
const proposed=original.replace(patch.before,patch.after);
const require=createRequire(root+'\\source\\package.json');
const {chromium}=require('playwright');
const origin='https://otzovik-review.invalid';
const sdk="\nconst cfg=window.__fixture,id='00000000-0000-4000-8000-000000000001',uid='00000000-0000-4000-8000-000000000002',path=id+'/avatar/old.webp',rid='00000000-0000-4000-8000-000000000003';\nconst st=window.__specialist??={calls:[],rows:cfg.mode.startsWith('delete')?[{object_name:path,kind:'avatar',caption:'Synthetic avatar'}]:[],objects:[],failList:false,attempt:0};\nconst ok=data=>({data,error:null});\nconst err=(msg,released=false,code)=>({data:null,error:{context:new Response(JSON.stringify({error:msg,reservation_released:released,code}),{status:code==='PT409'?409:422,headers:{'Content-Type':'application/json'}})}});\nexport function createClient(url,key){\n if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong synthetic target');\n return{auth:{getSession:async()=>ok({session:{user:{id:uid},access_token:'NOT_REAL'}})},storage:{from(bucket){if(bucket!=='specialist-media')throw Error('wrong bucket');return{download:async()=>ok(new Blob(['synthetic'],{type:'image/webp'})),list:async prefix=>ok(st.objects.filter(x=>x.startsWith(prefix+'/')).map(x=>({name:x.split('/').at(-1)})))}}},rpc:async(name,args)=>{\n if(name==='get_my_specialists')return ok([{id,profile_status:'draft',display_name:'Synthetic specialist'}]);\n if(name==='get_my_specialist_upload_capability')return ok({protocol:1,enabled:cfg.mode!=='disabled',deletions_enabled:cfg.mode!=='disabled'});\n if(name==='get_my_specialist_media'){if(st.failList){st.failList=false;return{error:{message:'synthetic refresh failure'}}}return ok(st.rows)}\n throw Error('unexpected RPC '+name);\n },functions:{invoke:async(name,{body})=>{\n if(name!=='specialist-media-gateway'||body.specialist_id!==id)throw Error('wrong gateway');\n st.calls.push({...body,data:body.data?body.data.slice(0,20):undefined});\n if(body.action==='reconcile')return ok({reservations:cfg.mode==='recover'&&!st.rows.length?[{id:rid,state:'uploading',object_exists:true,expired:true}]:[]});\n if(body.action==='upload'){\n  st.attempt++;\n  if(cfg.mode==='hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='retry'&&st.attempt===1)return err('Synthetic uncertain upload');\n  if(cfg.mode==='released'&&st.attempt===1)return err('Synthetic released reservation',true);\n  const object_name=id+'/'+body.kind+'/'+body.request_id+'.webp';st.rows.push({object_name,kind:body.kind,caption:body.caption});st.objects.push(object_name);\n  if(cfg.mode==='refresh-fail')st.failList=true;\n  return ok({object_name});\n }\n if(body.action==='delete'){if(cfg.mode==='delete-protected')return err('Operation not confirmed; refresh before retrying',false,'PT409');if(cfg.mode==='delete-generic')return err('Deletion pending; metadata and quota retained');st.rows=st.rows.filter(x=>x.object_name!==body.object_name);return ok({deleted:true})}\n if(body.action==='recover'){st.rows.push({object_name:id+'/portfolio/recovered.webp',kind:'portfolio',caption:'Recovered'});return ok({recovered:true})}\n throw Error('unexpected action');\n }}};\n}\n";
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
const url=origin+'/account-specialist-media.html?id='+id;
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#status').textContent.includes(s),s);
const calls=(p,a)=>p.evaluate(a=>window.__specialist.calls.filter(x=>x.action===a),a);
async function setup(p){await p.goto(url);await p.waitForFunction(()=>document.querySelector('#profile-name').textContent==='Synthetic specialist');await p.waitForFunction(()=>document.querySelector('#status').textContent!=='Загрузка…')}
async function select(p,kind='portfolio'){const data=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');x.fillStyle='#2671aa';x.fillRect(0,0,64,32);return c.toDataURL('image/png').split(',')[1]});await p.locator('#kind').selectOption(kind);await p.locator('#caption').fill('Synthetic caption');await p.locator('#file').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});}

try{
 await scenario('BASELINE PT409 loses structured error code','delete-protected',desktop,async p=>{
  await setup(p);p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('#items button').click();
  await status(p,'Operation not confirmed; refresh before retrying');
  assert.equal(await p.locator('#items article').count(),1);assert.equal((await calls(p,'delete')).length,1);
 });
 assets[patch.file]=Buffer.from(proposed).toString('base64');
 await scenario('CANDIDATE PT409 advises removal from publication first','delete-protected',mobile,async p=>{
  await setup(p);p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('#items button').click();
  await status(p,'сначала исключите его из публикации');
  assert.equal(await p.locator('#items article').count(),1);assert.equal((await calls(p,'delete')).length,1);
  assert.match(await p.getByRole('link',{name:'Настроить видимость в публикации'}).getAttribute('href'),new RegExp(id));
 });
 await scenario('CANDIDATE generic conflict retains generic server warning','delete-generic',desktop,async p=>{
  await setup(p);p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('#items button').click();
  await status(p,'Deletion pending; metadata and quota retained');
  assert.equal(await p.locator('#items article').count(),1);assert.equal((await calls(p,'delete')).length,1);
 });
 await scenario('CANDIDATE successful delete refreshes list','delete-success',desktop,async p=>{
  await setup(p);p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('#items button').click();
  await status(p,'Фотография удалена');assert.equal(await p.locator('#items article').count(),0);
 });
 await scenario('CANDIDATE released reservation still uses fresh UUID','released',mobile,async p=>{
  await setup(p);await select(p);await p.locator('#save').click();await status(p,'Synthetic released reservation');await p.locator('#save').click();await status(p,'Фотография сохранена');const a=await calls(p,'upload');assert.equal(a.length,2);assert.notEqual(a[0].request_id,a[1].request_id);
 });
 await scenario('CANDIDATE uncertain reservation still uses same UUID','retry',desktop,async p=>{
  await setup(p);await select(p);await p.locator('#save').click();await status(p,'Synthetic uncertain upload');await p.locator('#save').click();await status(p,'Фотография сохранена');const a=await calls(p,'upload');assert.equal(a.length,2);assert.equal(a[0].request_id,a[1].request_id);
 });
 assert.equal(external.length,0);console.log('TOTAL '+passed+'/6; baseline reproduction 1; corrected candidate checks 5; external '+external.length);
}finally{await browser.close()}
