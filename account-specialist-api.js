import {createClient} from './supabase-sdk-2-115-0.js';
import {createPageSessionFence} from './account-specialist-session-fence.js';
import {isUUID,navigation} from './account-specialist-ui.js?v=2';
import {confirmedDirectURL} from './account-specialist-direct-publish.js';
export const sb=createClient('https://rzhlcszqtuhkhfibygnk.supabase.co','sb_publishable_yhqWJ1eWUznBkqKwPogTrw_xCdCbFA-');
let fence=null,invalidated=false,accessDenied=false;
const protectedSectionReads=new Set(['get_my_specialist_services','get_my_specialist_settings']);
const cleanup=new Set();
export const sectionCurrent=()=>!invalidated&&!!fence?.current();
export const sectionInvalidated=()=>invalidated;
export function requireCurrent(){if(!sectionCurrent())throw Error('Сессия или страница изменились. Откройте кабинет заново.');}
export function onSectionInvalidation(fn){if(invalidated)fn();else cleanup.add(fn);}
function invalidateSection(){
 if(invalidated)return;invalidated=true;
 const main=document.querySelector('main');
 for(const field of main.querySelectorAll('fieldset,button,input,textarea,select'))field.disabled=true;
 for(const fn of cleanup){try{fn();}catch{/* Still clear the visible document. */}}
 cleanup.clear();
 const note=document.createElement('p'),link=document.createElement('a');
 note.setAttribute('role','status');note.textContent=accessDenied?'Доступ к разделу не подтверждён. Откройте «Мои профили» заново.':'Сессия или страница изменились. Откройте кабинет заново.';
 link.href='account-home.html';link.textContent='Мои профили';main.replaceChildren(note,link);
}
export async function guarded(work){requireCurrent();try{const result=await work();requireCurrent();return result;}catch(e){requireCurrent();throw e;}}
addEventListener('pagehide',()=>{if(fence)fence.invalidate();else invalidateSection();});
function withStartupTimeout(work){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Не удалось открыть раздел вовремя. Обновите страницу.')),8000);
  Promise.resolve(work).then(
   value=>{clearTimeout(timer);resolve(value);},
   error=>{clearTimeout(timer);reject(error);}
  );
 });
}
// Only published data may decorate a verified owner section; never fetch private photo storage.
async function decoratePublicContext(id,slug){
 const note=document.querySelector('.specialist-public-action');if(note)note.textContent='Проверяем публичный профиль…';
 const still=()=>sectionCurrent()&&new URLSearchParams(location.search).get('id')===id;
 try{
  const owner=await rpc('get_my_specialist_publication_v1',{p_specialist_id:id});if(!still())return;
  if(owner?.specialist_id!==id||owner.slug!==slug||owner.mode!=='direct_text'||owner.state!=='published'||owner.public_enabled!==true||!isUUID(owner.selected_revision_id)){if(note)note.textContent='Публичный профиль пока недоступен.';return;}
  const revision=owner.selected_revision_id,origin='https://'+slug+'.xn--b1ajuq0c.com';
  const [url,data]=await Promise.all([confirmedDirectURL({id,slug,revision,sessionCurrent:still}),loadPublicAvatar(origin,id,slug,revision)]);
  if(!still())return;
  if(!url){if(note)note.textContent='Публичная ссылка пока не подтверждена.';return;}
  const title=document.querySelector('#specialist-context .specialist-context-copy strong'),avatar=document.querySelector('#specialist-context .specialist-context-avatar');
  if(title&&url===origin+'/'){let link=title.closest('a.cabinet-context-public-name');if(!link){link=document.createElement('a');link.className='cabinet-context-public-name';title.replaceWith(link);link.append(title);}link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.title='Открыть публичный профиль';link.setAttribute('aria-label','Открыть публичный профиль специалиста в новой вкладке');}
  if(avatar&&data){const img=document.createElement('img');img.src=data;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block';avatar.replaceChildren(img);}
  if(note){note.textContent='';note.hidden=true;}
 }catch{if(still()&&note)note.textContent='Публичная ссылка пока не подтверждена.';}
}
async function loadPublicAvatar(origin,id,slug,revision){
 try{
  if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(slug)||slug.includes('--'))return null;
  const r=await fetch(origin+'/profile.json',{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6500)});
  if(r.status!==200||r.url!==origin+'/profile.json'||r.headers.get('x-otzovik-specialist-id')!==id||r.headers.get('x-otzovik-specialist-revision')!==revision||!r.headers.get('content-type')?.startsWith('application/json'))return null;
  const p=await r.json();if(p?.profile_id!==id||p.revision_id!==revision||p.slug!==slug||!Array.isArray(p.photos))return null;
  const a=p.photos.filter(x=>x?.kind==='avatar');if(a.length!==1||!isUUID(a[0].id)||a[0].url!==origin+'/specialist-photo/'+a[0].id)return null;
  return a[0].url;
 }catch{return null;}
}
export async function context(section){
 const id=new URLSearchParams(location.search).get('id');
 if(invalidated)requireCurrent();
 if(!fence)fence=createPageSessionFence({onAuthStateChange:cb=>sb.auth.onAuthStateChange(cb),getSession:async()=>{const r=await sb.auth.getSession();if(r.error)throw Error('Не удалось проверить сессию.');return r;}},invalidateSection,{allowAnonymous:true});
 const started=await withStartupTimeout(fence.start());
 if(!started){if(!fence.anonymous())requireCurrent();location.replace('account-login.html?next='+encodeURIComponent(location.pathname.split('/').pop().replace(/(?:\.html)?$/i,'.html')+location.search));throw Error('Войдите в кабинет.');}
 requireCurrent();
 if(!isUUID(id))throw Error('Откройте сохранённого специалиста из «Мои профили».');
 const rows=await withStartupTimeout(rpc('get_my_specialists'));requireCurrent();const item=rows?.find(x=>x.id===id&&x.profile_status==='draft');if(!item)throw Error('Черновик не найден или недоступен.');
 try{sessionStorage.setItem('active_profile',JSON.stringify({kind:'specialist',id}));}catch{/* Optional hint; access is determined by the authenticated profile lookup. */}navigation(document.querySelector('.editor-nav'),id,section,item.display_name);document.getElementById('profile-name').textContent=item.display_name;void decoratePublicContext(id,item.slug);return id;
}
export async function rpc(name,args={}){
 try{const {data,error}=await guarded(()=>sb.rpc(name,args));requireCurrent();if(error)throw error;return data;}
 catch(error){
  requireCurrent();
  // An explicit protected read denial invalidates this page's presentation, not global authentication.
  if(error?.code==='42501'&&protectedSectionReads.has(name)&&isUUID(args.p_specialist_id)&&args.p_specialist_id===new URLSearchParams(location.search).get('id')){accessDenied=true;fence.invalidate();}
  throw error;
 }
}
export function message(error){return ['40001','PT409'].includes(error?.code)?'Данные уже изменились. Обновите страницу перед сохранением.':error?.code==='42501'?'Нет доступа к черновику или сессия истекла.':error?.code==='54000'?'Достигнут лимит. Удалите ненужные элементы.':['42883','PGRST202'].includes(error?.code)?'Раздел пока недоступен. Попробуйте позже.':error?.code==='23505'?'Элемент уже существует. Для замены аватара сначала удалите прежний.':error?.code==='22023'||String(error?.code||'').startsWith('23')?'Проверьте поля и ограничения формы.':error?.constructor===Error&&error.message&&!error.code?error.message:'Не удалось подтвердить операцию. Обновите список перед повторной попыткой.';}
export function status(value){if(!invalidated){const node=document.getElementById('status');if(node)node.textContent=value;}}
