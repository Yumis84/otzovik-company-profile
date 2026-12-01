import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const base='https://specialist-test.invalid',origin='https://salmcnhexlftrgtiryyo.supabase.co';
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const data={slug:'test-profile',display_name:'Public specialist '+('W'.repeat(100)),profession:'Consultant',specialization:'Public specialization',city:'Public city',description:'Public description',private_email:'PRIVATE_SENTINEL',draft:'DRAFT_SENTINEL',items:[{type:'service',name:'Public service',description:'Published service',from:1200,currency:'RUB'},{type:'contact',label:'Contact '+('x'.repeat(150)),href:'mailto:public@example.invalid'},{type:'contact',label:'SAFE_HTTPS',href:'https://example.invalid/'},{type:'contact',label:'SAFE_TEL',href:'tel:+123456789'},{type:'contact',label:'BAD_BCC',href:'mailto:a@example.invalid?bcc=b@example.invalid'},{type:'contact',label:'BAD_HASH',href:'mailto:a@example.invalid#x'},{type:'contact',label:'BAD_EMPTY_QUERY',href:'mailto:a@example.invalid?'},{type:'contact',label:'BAD_USERINFO',href:'https://a:b@example.invalid/'},{type:'contact',label:'BAD_SCRIPT',href:'javascript:alert(1)'},{type:'photo',id,kind:'avatar'},{type:'photo',id:other,kind:'portfolio',caption:'Public portfolio'},{type:'photo',id:'invalid',kind:'portfolio',caption:'INVALID_MEDIA_SENTINEL'},{type:'photo',id:'33333333-3333-4333-8333-333333333333',kind:'draft',caption:'DRAFT_MEDIA_SENTINEL'}]};
const names=['specialist-public.html','specialist-public.js','specialist-public-media.js','specialist-public.css','profile.css'];
const assets=Object.fromEntries(await Promise.all(names.map(async n=>[n,await fs.readFile(n,'utf8')])));
let mode='active',requests=[],blocked=[],errors=[];
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const q=route.request(),u=new URL(q.url());
  if(u.href==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.115.0/+esm'){
   const d=mode==='inactive'?{slug:'test-profile',is_active:false}:mode==='wrong'?{...data,slug:'other-profile'}:mode==='empty'?{...data,display_name:''}:mode==='null'?null:data;
   return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>({rpc:async()=>({data:'+JSON.stringify(d)+'})});'});
  }
  if(u.origin===origin&&u.pathname==='/functions/v1/specialist-media-gateway'){
   if(q.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey'}});
   requests.push({method:q.method(),slug:u.searchParams.get('slug'),view:u.searchParams.get('view'),id:u.searchParams.get('photo')});
   assert.ok(q.headers().authorization?.startsWith('Bearer eyJ'));
   return route.fulfill(mode==='404'?{status:404,headers:{'access-control-allow-origin':'*'},body:'Unavailable'}:{contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:png});
  }
  const n=u.pathname.slice(1);
  if(u.origin===base&&names.includes(n))return route.fulfill({contentType:n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':'text/html',body:assets[n]});
  blocked.push(u.origin+u.pathname);return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const url=base+'/specialist-public.html?slug=test-profile';let pass=0;
 for(const width of [320,390,768,1280,1440]){
  requests=[];await page.setViewportSize({width,height:1000});await page.goto(url);
  await page.locator('#portfolio img').waitFor({timeout:10000});await page.locator('#avatar img').waitFor({timeout:10000});
  assert.equal(await page.locator('#specialization').textContent(),data.specialization);
  assert.equal(await page.locator('#portfolio img').count(),1);
  assert.ok(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0)));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
  const body=await page.locator('body').innerText();
  for(const s of ['PRIVATE_SENTINEL','DRAFT_SENTINEL','DRAFT_MEDIA_SENTINEL','INVALID_MEDIA_SENTINEL','BAD_BCC','BAD_HASH','BAD_EMPTY_QUERY','BAD_USERINFO','BAD_SCRIPT'])assert.ok(!body.includes(s),s);
  assert.deepEqual((await page.locator('#contact-items a').evaluateAll(a=>a.map(x=>x.getAttribute('href')))).sort(),['mailto:public@example.invalid','https://example.invalid/','tel:+123456789'].sort());
  assert.deepEqual(requests.map(r=>r.id).sort(),[id,other].sort());
  assert.ok(requests.every(r=>r.method==='POST'&&r.slug==='test-profile'&&r.view==='published'));
  console.log('PASS width '+width+' decoded photos, no overflow, selected media and safe contacts only');pass++;
 }
 mode='404';requests=[];await page.reload();await page.locator('#profile').waitFor();await page.locator('#profile [role=status]').waitFor();
 assert.equal(await page.locator('img').count(),0);assert.equal(await page.locator('#media').isVisible(),false);assert.equal(requests.length,2);
 console.log('PASS photo404 fallback');pass++;
 for(const m of ['inactive','wrong','empty','null']){
  mode=m;requests=[];await page.reload();
  await page.waitForFunction(()=>document.querySelector('#status').textContent!=='Загружаем профиль…');
  assert.equal(await page.locator('#status').textContent(),m==='inactive'?'Профиль временно деактивирован.':'Профиль пока недоступен.');
  assert.equal(await page.locator('#profile').isVisible(),false);assert.equal(requests.length,0);assert.equal(await page.locator('img').count(),0);
  console.log('PASS '+m+' no published data or media fetch');pass++;
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log('TOTAL '+pass+'/10 no page errors, no unexpected requests');
}finally{await browser.close();}
