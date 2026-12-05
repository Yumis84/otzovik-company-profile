import assert from'node:assert/strict';
import fs from'node:fs/promises';
import path from'node:path';
import{fileURLToPath}from'node:url';
import{chromium}from'playwright';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const companyId='11111111-2222-4333-8444-555555555555';
const pilot=['account-profile.html','account-billing.html','account-services.html'];
const control='account-branches.html';
const initialFiles=['account-home.html','account-profile.html','account-branches.html','account-services.html','account-media.html','account-reviews.html','account-qna.html','account-sources.html','account-billing.html','account-ai-assistant.html','account-notifications.html','account-analytics.html'];
const hidden={owner:[],admin:['account-access.html','account-billing.html'],analyst:['account-access.html','account-billing.html','account-profile.html','account-branches.html','account-services.html','account-media.html','account-reviews.html','account-qna.html','account-sources.html']};
const moduleSource=await fs.readFile(path.join(root,'account-compact-navigation.js'),'utf8');
assert(!(await fs.readFile(path.join(root,control),'utf8')).includes('account-compact-navigation.js'),`${control} source must remain outside pilot`);
const supabaseMock=`
const wait=()=>new Promise(resolve=>setTimeout(resolve,250));
const result=data=>({data,error:null});
const chain=data=>new Proxy({}, {get(_target,key){if(key==='then')return(resolve)=>resolve(result(data));return()=>chain(data)}});
export function createClient(){
 const role=globalThis.__compactTestRole||'owner';
 const company={id:'${companyId}',name:'Тестовая компания',slug:'test-company',description:'Описание',website:'https://example.test',phone:'+70000000000',city:'Калининград',email:'test@example.test'};
 return{
  auth:{getSession:async()=>{await wait();return result({session:{user:{id:'user-1'},access_token:'token-1'}})},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc:async(name)=>{if(name==='get_my_companies'){await wait();return result([{company,membership:{role,verification_status:'verified'}}])}if(name==='get_public_company_profile_v2')return result({locations:[],services:[]});if(name==='get_my_company_publication_status')return result({status:'published'});if(name==='get_my_company_services')return result([]);if(name==='get_my_company_billing')return result({});return result([])},
  from:()=>chain([]),storage:{from:()=>({createSignedUrl:async()=>result(null)})}
 }
}`;

async function localRoute(route){
 const requestUrl=new URL(route.request().url());
 if(requestUrl.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:supabaseMock});
 if(requestUrl.hostname!=='compact.test')return route.fulfill({status:204,body:''});
 const relative=decodeURIComponent(requestUrl.pathname.slice(1))||'index.html';
 if(relative==='account-compact-navigation.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:moduleSource});
 const safe=path.resolve(root,relative);if(!safe.startsWith(root+path.sep))return route.abort();
 try{const body=await fs.readFile(safe);const ext=path.extname(safe);const contentType=ext==='.html'?'text/html; charset=utf-8':ext==='.js'?'text/javascript; charset=utf-8':ext==='.css'?'text/css; charset=utf-8':'application/octet-stream';return route.fulfill({contentType,body})}catch{return route.fulfill({status:404,body:'not found'})}
}
const hrefFiles=locator=>locator.evaluateAll(nodes=>nodes.map(a=>(a.getAttribute('href')||'').split('?')[0]));

const hrefs=locator=>locator.evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const role of Object.keys(hidden))for(const width of[390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.route('https://compact.test/**',route=>{const pathname=new URL(route.request().url()).pathname;if(pathname==='/account-compact-navigation.js')return route.fulfill({contentType:'text/javascript',body:moduleSource});return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main><nav aria-label="Навигация кабинета"></nav></main>'})});
  await page.goto('https://compact.test/');
  await page.evaluate(({files,hidden,role,companyId})=>import('/account-compact-navigation.js').then(({installCompactNavigation})=>{const nav=document.querySelector('nav');for(const file of files){const a=document.createElement('a');a.textContent=file;a.href=file==='account-home.html'?file:file+'?company_id='+companyId;if(file==='account-analytics.html')a.className='active';nav.append(a)}installCompactNavigation(nav);for(const file of hidden[role])nav.querySelector('a[href^="'+file+'"]')?.remove()}),{files:initialFiles,hidden,role,companyId});
  await page.waitForTimeout(30);const source=page.locator('main>nav'),compact=page.locator('.account-compact-nav');
  assert.equal(await source.isVisible(),width===1280);assert.equal(await compact.isVisible(),width===390);
  if(width===390){await compact.locator('button').press('ArrowDown');assert.deepEqual(await hrefFiles(compact.locator('a')),initialFiles.filter(file=>!hidden[role].includes(file)));await page.keyboard.press('Escape')}
  await page.close();
 }
 console.log('PASS synthetic-role presenter: owner/admin/analyst at 390/1280');

 for(const role of Object.keys(hidden))for(const file of[...pilot,control])for(const width of[390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});await page.addInitScript(value=>{globalThis.__compactTestRole=value},role);await page.route('**/*',localRoute);
  await page.goto(`https://compact.test/${file}?company_id=${companyId}`,{waitUntil:'domcontentloaded'});
  const source=page.locator('main nav[aria-label="Навигация кабинета"]'),compact=page.locator('.account-compact-nav');
  if(file===control){await page.waitForTimeout(650);assert.equal(await compact.count(),0,`${control} must remain outside pilot`);await page.close();continue}
  await page.waitForSelector('.account-compact-nav',{state:'attached'});
  assert.deepEqual(await hrefs(compact.locator('a')),await hrefs(source.locator('a')),'presenter mirrors source during auth settlement');
  await page.waitForTimeout(650);
  const settledSource=await hrefFiles(source.locator('a'));
  assert.deepEqual(await hrefs(compact.locator('a')),await hrefs(source.locator('a')),`${file} ${role} presented links after role settlement`);
  assert.equal(await source.isVisible(),width===1280);assert.equal(await compact.isVisible(),width===390);
  if(width===390){await compact.locator('button').click();assert.equal(await compact.locator('.account-compact-nav-menu').isVisible(),true);for(const candidate of hidden[role])if(!settledSource.includes(candidate))assert(!(await hrefFiles(compact.locator('a'))).includes(candidate),`must not restore hidden ${candidate}`)}
  await page.close();
 }
 console.log('PASS actual HTML: profile/billing/services at 390/1280 across auth settlement and owner/admin/analyst; branches unchanged');
}finally{await browser.close()}
