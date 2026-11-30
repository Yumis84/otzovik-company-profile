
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
const sdk="\nconst cfg=window.__fixture;\nconst id='00000000-0000-4000-8000-000000000001',owner='00000000-0000-4000-8000-000000000002',oldPath=id+'/cover/old.webp';\nconst st=window.__mediaState??={calls:[],rows:cfg.mode.startsWith('archive')?[{id:'00000000-0000-4000-8000-000000000003',storage_object_name:oldPath,media_type:'cover',status:'published'}]:[],objects:[],archived:[],removed:false};\nconst track=(name,args)=>st.calls.push({name,args});\nconst auth={getSession:async()=>({data:{session:{user:{id:owner,email:'synthetic@example.invalid'},access_token:'NOT_A_REAL_TOKEN'}}}),getUser:async()=>({data:{user:{id:owner}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})};\nconst company={company:{id,name:'Synthetic Company',slug:'synthetic-company'},membership:{role:'owner'}};\nconst success=data=>({data,error:null});\nconst storage={from(bucket){if(bucket!=='company-media')throw Error('wrong bucket');return{\n async upload(path,file,options){track('upload',{path,type:file.type,size:file.size,options});if(cfg.mode==='upload-denied')return{error:{message:'Synthetic storage denied'}};if(cfg.mode==='hold')await new Promise(r=>window.__release=r);st.objects.push(path);return success({path})},\n async createSignedUrl(path){return success({signedUrl:'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%222%22%20height=%222%22%3E%3C/svg%3E'})},\n async remove(paths){track('remove',paths);if(cfg.mode==='archive-remove-fail')return{error:{message:'Synthetic removal failed'}};st.removed=true;return success([])}\n}}};\nexport function createClient(url,key){\n if(url!=='https://salmcnhexlftrgtiryyo.supabase.co'||key!=='sb_publishable_OFFLINE_REVIEW_SYNTHETIC_NOT_A_REAL_KEY')throw Error('wrong target');\n return{auth,storage,from(table){if(table!=='company_media')throw Error('unexpected table');let filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},limit(){return q},maybeSingle(){return Promise.resolve(success(null))},order(){return Promise.resolve(success(st.rows.filter(x=>x.status===filters.status)))}};return q},\n async rpc(name,args){\n if(name==='get_my_companies')return success([company]);\n if(name==='list_my_company_photo_archive'){track(name,args);return success(st.archived)}\n track(name,args);\n if(name==='register_my_company_media'){\n  if(cfg.mode==='conflict')return{error:{code:'23505',message:'conflict'}};\n  if(cfg.mode==='malformed')return success({company_id:id,object_name:'wrong',status:'published'});\n  const row={id:owner,storage_object_name:args.p_storage_object_name,media_type:args.p_media_type,status:'published'};st.rows=[row];return success({company_id:id,object_name:row.storage_object_name,status:'published'});\n }\n if(name==='unpublish_my_company_media_v2'){const row=st.rows.shift();st.archived.push(row);return success({company_id:id,object_name:args.p_storage_object_name,status:'archived'})}\n if(name==='prepare_my_company_photo_purge'){\n  if(cfg.mode==='archive-protected')return{error:{code:'PT409',message:'snapshot'}};\n  if(st.removed)st.archived=[];\n  return success({object_name:oldPath,deleted:st.removed});\n }\n return success([]);\n }};\n}\n";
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
const id='00000000-0000-4000-8000-000000000001';
const url=origin+'/account-media.html?company_id='+id;
async function setup(p){await p.goto(url);await p.waitForFunction(()=>document.querySelector('#active-company-name')?.textContent==='Synthetic Company')}
async function upload(p,kind='cover'){
 const data=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');x.fillStyle='#2671aa';x.fillRect(0,0,64,32);return c.toDataURL('image/png').split(',')[1]});
 await p.locator('#media-kind').evaluate((e,k)=>e.value=k,kind);
 await p.locator('#media-file').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
}
const state=p=>p.evaluate(()=>window.__mediaState);
const waitState=(p,s)=>p.waitForFunction(s=>document.querySelector('#media-state').textContent.includes(s),s);
try{
 await scenario('desktop actual canvas upload and register','success',desktop,async p=>{
  await setup(p);await upload(p);await waitState(p,'Фотография загружена и опубликована');
  await p.locator('[data-kind="cover"] img').waitFor();
  const x=await state(p),u=x.calls.find(x=>x.name==='upload'),r=x.calls.find(x=>x.name==='register_my_company_media');
  assert.equal(u.args.type,'image/webp');assert.ok(u.args.size>0);assert.equal(u.args.options.upsert,false);
  assert.match(u.args.path,new RegExp('^'+id+'/cover/[0-9a-f-]+\\.webp$'));assert.equal(r.args.p_storage_object_name,u.args.path);assert.equal(r.args.p_company_id,id);
 });
 await scenario('mobile repeat submit and other picker blocked','hold',mobile,async p=>{
  await setup(p);await upload(p);await p.waitForFunction(()=>typeof window.__release==='function');
  await p.evaluate(()=>{document.querySelector('#media-form').requestSubmit();document.querySelector('[data-kind="logo"]').click()});
  assert.equal(await p.locator('#media-kind').inputValue(),'cover');assert.equal((await state(p)).calls.filter(x=>x.name==='upload').length,1);
  await p.evaluate(()=>window.__release());await waitState(p,'Фотография загружена и опубликована');
  assert.equal((await state(p)).calls.filter(x=>x.name==='register_my_company_media').length,1);
  await p.waitForFunction(()=>!document.querySelector('#media-form').dataset.uploadBusy);
 });
 await scenario('storage refusal never registers','upload-denied',mobile,async p=>{
  await setup(p);await upload(p);await waitState(p,'Synthetic storage denied');
  const x=await state(p);assert.equal(x.calls.filter(x=>x.name==='register_my_company_media').length,0);assert.equal(x.objects.length,0);
 });
 await scenario('registration conflict refreshes without blind deletion','conflict',desktop,async p=>{
  await setup(p);await upload(p);await waitState(p,'Фотография изменяется в другой операции');
  const x=await state(p);assert.equal(x.objects.length,1);assert.equal(x.calls.filter(x=>x.name==='remove').length,0);
  assert.equal(await p.locator('[data-kind="cover"] img').count(),0);
 });
 await scenario('malformed registration no false success','malformed',mobile,async p=>{
  await setup(p);await upload(p);await waitState(p,'Регистрация фотографии не подтверждена');
  assert.equal((await state(p)).calls.filter(x=>x.name==='remove').length,0);
 });
 for(const mode of ['archive-success','archive-protected','archive-remove-fail'])await scenario(mode,mode,desktop,async(p,d)=>{
  await setup(p);await p.locator('[data-kind="cover"] img').waitFor();
  // accept synthetic confirmation dialogs only
  p.removeAllListeners('dialog');p.on('dialog',dialog=>dialog.accept());
  await p.locator('.media-delete').click();await waitState(p,'Фотография снята с публикации');
  await p.locator('#archived-photos button').waitFor();
  assert.equal((await state(p)).calls.filter(x=>x.name==='remove').length,0);
  await p.locator('#archived-photos button').click();
  if(mode==='archive-success'){await waitState(p,'Файл удалён окончательно');assert.equal((await state(p)).calls.filter(x=>x.name==='prepare_my_company_photo_purge').length,2);assert.equal(await p.locator('#archived-photos button').count(),0)}
  if(mode==='archive-protected'){await waitState(p,'Фотография используется в снимке публикации');assert.equal((await state(p)).calls.filter(x=>x.name==='remove').length,0);assert.equal(await p.locator('#archived-photos button').count(),1)}
  if(mode==='archive-remove-fail'){await waitState(p,'Synthetic removal failed');assert.equal(await p.locator('#archived-photos button').count(),1);assert.equal((await state(p)).calls.filter(x=>x.name==='prepare_my_company_photo_purge').length,2)}
 });
 console.log('TOTAL '+passed+'/8 browser media mock scenarios PASS; blocked external requests '+external.length+'; origins '+JSON.stringify([...new Set(external)]));
}finally{await browser.close()}
