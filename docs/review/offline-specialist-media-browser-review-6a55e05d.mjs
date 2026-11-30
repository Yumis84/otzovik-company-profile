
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
const sdk="\nconst cfg=window.__fixture,id='00000000-0000-4000-8000-000000000001',uid='00000000-0000-4000-8000-000000000002',path=id+'/avatar/old.webp',rid='00000000-0000-4000-8000-000000000003';\nconst st=window.__specialist??={calls:[],rows:cfg.mode.startsWith('delete')?[{object_name:path,kind:'avatar',caption:'Synthetic avatar'}]:[],objects:[],failList:false,attempt:0};\nconst ok=data=>({data,error:null});\nconst err=(msg,released=false)=>({data:null,error:{context:{json:async()=>({error:msg,reservation_released:released})}}});\nexport function createClient(url,key){\n if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong synthetic target');\n return{auth:{getSession:async()=>ok({session:{user:{id:uid},access_token:'NOT_REAL'}})},storage:{from(bucket){if(bucket!=='specialist-media')throw Error('wrong bucket');return{download:async()=>ok(new Blob(['synthetic'],{type:'image/webp'})),list:async prefix=>ok(st.objects.filter(x=>x.startsWith(prefix+'/')).map(x=>({name:x.split('/').at(-1)})))}}},rpc:async(name,args)=>{\n if(name==='get_my_specialists')return ok([{id,profile_status:'draft',display_name:'Synthetic specialist'}]);\n if(name==='get_my_specialist_upload_capability')return ok({protocol:1,enabled:cfg.mode!=='disabled',deletions_enabled:cfg.mode!=='disabled'});\n if(name==='get_my_specialist_media'){if(st.failList){st.failList=false;return{error:{message:'synthetic refresh failure'}}}return ok(st.rows)}\n throw Error('unexpected RPC '+name);\n },functions:{invoke:async(name,{body})=>{\n if(name!=='specialist-media-gateway'||body.specialist_id!==id)throw Error('wrong gateway');\n st.calls.push({...body,data:body.data?body.data.slice(0,20):undefined});\n if(body.action==='reconcile')return ok({reservations:cfg.mode==='recover'&&!st.rows.length?[{id:rid,state:'uploading',object_exists:true,expired:true}]:[]});\n if(body.action==='upload'){\n  st.attempt++;\n  if(cfg.mode==='hold')await new Promise(r=>window.__release=r);\n  if(cfg.mode==='retry'&&st.attempt===1)return err('Synthetic uncertain upload');\n  if(cfg.mode==='released'&&st.attempt===1)return err('Synthetic released reservation',true);\n  const object_name=id+'/'+body.kind+'/'+body.request_id+'.webp';st.rows.push({object_name,kind:body.kind,caption:body.caption});st.objects.push(object_name);\n  if(cfg.mode==='refresh-fail')st.failList=true;\n  return ok({object_name});\n }\n if(body.action==='delete'){if(cfg.mode==='delete-protected')return err('Synthetic published photo protected');st.rows=st.rows.filter(x=>x.object_name!==body.object_name);return ok({deleted:true})}\n if(body.action==='recover'){st.rows.push({object_name:id+'/portfolio/recovered.webp',kind:'portfolio',caption:'Recovered'});return ok({recovered:true})}\n throw Error('unexpected action');\n }}};\n}\n";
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
 await scenario('specialist portfolio upload WebP private draft','success',desktop,async p=>{await setup(p);await select(p);await p.locator('#save').click();await status(p,'Фотография сохранена в приватном черновике');const [u]=await calls(p,'upload');assert.equal(u.mime,'image/webp');assert.equal(u.kind,'portfolio');assert.equal(u.caption,'Synthetic caption');assert.ok(u.data);assert.equal(await p.locator('#items article').count(),1);assert.equal(await p.locator('#file').inputValue(),'')});
 await scenario('mobile duplicate upload prevented','hold',mobile,async p=>{await setup(p);await select(p);await p.locator('#save').click();await p.waitForFunction(()=>typeof window.__release==='function');await p.evaluate(()=>document.querySelector('#media-form').requestSubmit());assert.equal((await calls(p,'upload')).length,1);assert.equal(await p.locator('#save').isDisabled(),true);await p.evaluate(()=>window.__release());await status(p,'Фотография сохранена');assert.equal((await calls(p,'upload')).length,1)});
 await scenario('uncertain retry preserves request UUID','retry',desktop,async p=>{await setup(p);await select(p);await p.locator('#save').click();await status(p,'Synthetic uncertain upload');await p.locator('#save').click();await status(p,'Фотография сохранена');const a=await calls(p,'upload');assert.equal(a.length,2);assert.equal(a[0].request_id,a[1].request_id)});
 await scenario('released reservation creates fresh request UUID','released',mobile,async p=>{await setup(p);await select(p);await p.locator('#save').click();await status(p,'Synthetic released reservation');await p.locator('#save').click();await status(p,'Фотография сохранена');const a=await calls(p,'upload');assert.equal(a.length,2);assert.notEqual(a[0].request_id,a[1].request_id)});
 await scenario('acknowledged upload refresh failure retry does not upload again','refresh-fail',desktop,async p=>{await setup(p);await select(p);await p.locator('#save').click();await status(p,'Не удалось обновить список');assert.equal(await p.locator('#save').isDisabled(),true);await p.locator('#retry-media').click();await status(p,'Фотография сохранена');await p.waitForFunction(()=>!document.querySelector('#fields').disabled);assert.equal((await calls(p,'upload')).length,1);assert.equal(await p.locator('#file').inputValue(),'')});
 await scenario('disabled capability prevents upload','disabled',mobile,async p=>{await setup(p);await status(p,'Изменение фотографий пока недоступно');assert.equal(await p.locator('#save').isDisabled(),true);assert.equal((await calls(p,'upload')).length,0)});
 for(const mode of ['delete-success','delete-protected'])await scenario(mode,mode,desktop,async p=>{await setup(p);p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.locator('#items button').click();if(mode==='delete-success'){await status(p,'Фотография удалена');assert.equal(await p.locator('#items article').count(),0)}else{await status(p,'Synthetic published photo protected');assert.equal(await p.locator('#items article').count(),1)}assert.equal((await calls(p,'delete')).length,1)});
 await scenario('recover interrupted private upload','recover',mobile,async p=>{await setup(p);await p.getByRole('button',{name:'Проверить завершение'}).click();await status(p,'Загрузка восстановлена');assert.equal((await calls(p,'recover')).length,1);assert.equal(await p.locator('#items article').count(),1)});
 console.log('TOTAL '+passed+'/9 browser specialist media mock scenarios PASS; blocked external requests '+external.length+'; origins '+JSON.stringify([...new Set(external)]));
}finally{await browser.close()}
