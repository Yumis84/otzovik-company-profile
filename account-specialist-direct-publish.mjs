// Text-only direct publication helper. No generated-page receipt is implied.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugRx=/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const keys=['display_name','profession','specialization','city','description'];
const ru={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
export function suggestSpecialistSlug(name){const raw=Array.from(String(name||'').trim().toLowerCase(),c=>ru[c]??c).join('').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,63).replace(/-+$/g,'');return raw.length>=3?raw:'';}
export function publicOwnerState(state,id,slug,fields){if(!state||state.specialist_id!==id||state.slug!==slug||state.mode!=='direct_text'||state.public_enabled!==true||!Number.isSafeInteger(state.version)||state.version<1||!state.preview||!UUID.test(id)||!slugRx.test(slug)||slug.includes('--'))return false;return keys.every(k=>String(state.preview[k]??'').trim()===String(fields[k]??'').trim());}
export async function confirmedDirectURL({id,slug,revision,fetcher=fetch,sessionCurrent=()=>true}){if(!UUID.test(id)||!UUID.test(revision)||!slugRx.test(slug)||slug.includes('--')||!sessionCurrent())return null;const expected='https://'+slug+'.xn--b1ajuq0c.com/';try{const r=await fetcher(expected,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)});if(!sessionCurrent()||r.status!==200||r.url!==expected||r.headers.get('x-otzovik-specialist-id')!==id||r.headers.get('x-otzovik-specialist-revision')!==revision||!r.headers.get('content-type')?.startsWith('text/html'))return null;return expected;}catch{return null;}}
export async function publishSavedSpecialist({id,slug,fields,readOwner,publish,requestId,fetcher,sessionCurrent}){
 if(!sessionCurrent())return {status:'session_changed'};
 try{
 const state=await readOwner(id);if(!sessionCurrent()||!publicOwnerState(state,id,slug,fields))return {status:'saved_unavailable'};
 if(state.state==='published'&&UUID.test(state.selected_revision_id)&&state.published_source_version===state.version){
 const url=await confirmedDirectURL({id,slug,revision:state.selected_revision_id,fetcher,sessionCurrent});
 if(url)return {status:'published',url,revision:state.selected_revision_id};}
 const rid=requestId(id,state.version);if(!UUID.test(rid))return {status:'saved_unavailable'};
 const receipt=await publish({id,version:state.version,requestId:rid});if(!sessionCurrent()||receipt?.mode!=='direct_text'||receipt.specialist_id!==id||receipt.source_version!==state.version||receipt.published!==true||!UUID.test(receipt.revision_id))return {status:'saved_pending'};
 const after=await readOwner(id);if(!sessionCurrent()||!publicOwnerState(after,id,slug,fields)||after.state!=='published'||after.selected_revision_id!==receipt.revision_id)return {status:'saved_pending'};
 const url=await confirmedDirectURL({id,slug,revision:receipt.revision_id,fetcher,sessionCurrent});
 return url?{status:'published',url,revision:receipt.revision_id}:{status:'saved_pending'};
 }catch{return {status:'saved_pending'};}
}
