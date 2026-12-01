// Review-only, offline. Run from repository root with Node 24.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const source=await readFile('supabase/functions/company-public-profile/staging-company-public-profile.js','utf8');
const hash=(s,alg='sha256')=>createHash(alg).update(s).digest('hex');
assert.equal(hash('blob '+Buffer.byteLength(source)+'\0'+source,'sha1'),'8212703810488b363260866a2ae4ba4af572f94d');console.log('PIN source SHA256 '+hash(source));
const {createCompanyPublicHandler}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const key='SYNTHETIC_KEY_ONLY', slug='fixture-company',id='11111111-1111-4111-8111-111111111111',revision='a'.repeat(64),bucket='company-publication-artifacts-staging',body='<html><h1>PUBLIC_COMPANY_FIXTURE</h1></html>',shell={slug,activity:'inactive'};
function item(asset='index.html',content=body,type='text/html; charset=utf-8'){return{bucket,company_id:id,revision,sha256:hash(content),object_name:id+'/'+revision+'/'+asset,content_type:type}}
let pass=0;
async function run(label,{asset='',method='GET',resolver=null,profile=shell,storage=body,resolverStatus=200,profileStatus=200,storageStatus=200,fail='',expected=200,sequence=['resolver','profile'],neutral=true,query=''}={}){
 const calls=[];const handler=createCompanyPublicHandler({serviceKey:key,fetchImpl:async(url,opt)=>{
 assert.ok(url.startsWith('https://salmcnhexlftrgtiryyo.supabase.co/'));assert.equal(opt.headers.apikey,key);assert.equal(opt.redirect,'error');
 const kind=url.includes('/rpc/resolve_company_public_asset')?'resolver':url.includes('/rpc/get_public_company_profile_v2')?'profile':'storage';calls.push(kind);
 if(fail===kind)throw Error('SECRET_SENTINEL');
 if(kind==='resolver'){assert.equal(opt.method,'POST');assert.deepEqual(JSON.parse(opt.body),{p_slug:slug,p_asset:asset||'index.html'});return new Response(JSON.stringify(resolver),{status:resolverStatus});}
 if(kind==='profile'){assert.equal(opt.method,'POST');assert.deepEqual(JSON.parse(opt.body),{p_slug:slug});return new Response(JSON.stringify(profile),{status:profileStatus});}
 assert.equal(url,'https://salmcnhexlftrgtiryyo.supabase.co/storage/v1/object/authenticated/'+bucket+'/'+resolver.object_name);return new Response(storage,{status:storageStatus});}});
 const r=await handler(new Request('https://fixture.invalid/functions/v1/company-public-profile/'+slug+'/'+asset+query,{method}));assert.equal(r.status,expected,label);assert.deepEqual(calls,sequence,label);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');const out=await r.text();assert.ok(!out.includes(key)&&!out.includes('SECRET_SENTINEL')&&!out.includes('DRAFT_SENTINEL'));
 if(expected===200&&neutral){assert.equal(r.headers.get('Content-Type'),'text/html; charset=utf-8');assert.equal(r.headers.get('Content-Security-Policy'),"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");assert.equal(r.headers.get('Location'),null);assert.ok(!out.includes('PUBLIC_COMPANY_FIXTURE')&&!out.includes(slug));if(method==='HEAD'){assert.equal(out,'');assert.ok(Number(r.headers.get('Content-Length'))>0);}else{assert.ok(out.includes('\u041f\u0440\u043e\u0444\u0438\u043b\u044c \u0432\u0440\u0435\u043c\u0435\u043d\u043d\u043e \u0434\u0435\u0430\u043a\u0442\u0438\u0432\u0438\u0440\u043e\u0432\u0430\u043d'));assert.equal(Number(r.headers.get('Content-Length')),Buffer.byteLength(out));assert.ok(!/<(?:a|img|script|link)\b/i.test(out));}}
 if(expected===200&&!neutral)assert.equal(out,method==='HEAD'?'':storage);
 if(expected!==200)assert.ok(!out.includes('PUBLIC_COMPANY_FIXTURE'));
 console.log('PASS '+label+' '+r.status+' '+calls.join(','));pass++;return r;
}
await run('active published',{resolver:item(),sequence:['resolver','storage'],neutral:false});
const get=await run('inactive root GET');const head=await run('inactive root HEAD',{method:'HEAD'});assert.equal(get.headers.get('Content-Length'),head.headers.get('Content-Length'));
await run('inactive index.html',{asset:'index.html'});await run('reactivated same route',{resolver:item(),sequence:['resolver','storage'],neutral:false});
for(const asset of ['profile.css','profile.json','profile.md','llms.txt','media/photo.webp'])await run('inactive asset '+asset,{asset,expected:404,sequence:['resolver']});
for(const [label,profile] of [['unknown',null],['active without receipt',{slug,activity:'active'}],['active candidate',{slug,id}],['wrong slug',{slug:'other-company',activity:'inactive'}],['extra private field',{...shell,private:'DRAFT_SENTINEL'}],['array',[shell]],['primitive','inactive'],['missing activity',{slug}]])await run(label,{profile,expected:404});
await run('resolver outage',{resolverStatus:500,expected:503,sequence:['resolver']});
await run('fallback outage',{profileStatus:500,expected:503});
await run('fallback throws',{fail:'profile',expected:503});
await run('invalid resolver false',{resolver:false,expected:404,sequence:['resolver']});
await run('wrong bucket',{resolver:{...item(),bucket:'foreign'},expected:503,sequence:['resolver']});
await run('wrong object',{resolver:{...item(),object_name:'wrong'},expected:503,sequence:['resolver']});
await run('bad digest no fallback',{resolver:item(),storage:body+' DRAFT_SENTINEL',expected:503,sequence:['resolver','storage']});
await run('storage missing no fallback',{resolver:item(),storageStatus:404,expected:503,sequence:['resolver','storage']});
await run('active HEAD',{resolver:item(),method:'HEAD',sequence:['resolver','storage'],neutral:false});
await run('query rejected',{query:'?x=1',expected:404,sequence:[]});
await run('method rejected',{method:'POST',expected:405,sequence:[]});
assert.equal(pass,29);console.log('TOTAL '+pass+'/29');
