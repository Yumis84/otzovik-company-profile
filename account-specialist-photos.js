import{confirmedDirectURL}from'./account-specialist-direct-publish.js';
const BASE='https://rzhlcszqtuhkhfibygnk.supabase.co',KEY='sb_publishable_yhqWJ1eWUznBkqKwPogTrw_xCdCbFA-',endpoint=BASE+'/functions/v1/specialist-media-direct-v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function mountSpecialistPhotos({client:s,sessionCurrent,profileId:ID,slug:SLUG,onReady=()=>{}}){
if(!UUID.test(ID)||!/^([a-z0-9][a-z0-9-]{1,61}[a-z0-9])$/.test(SLUG)||typeof sessionCurrent!=='function')throw Error('profile');
let alive=true;const listener=new AbortController();const guard={current:()=>alive&&sessionCurrent()};const el=id=>document.getElementById(id),publish=el('publish'),grid=el('grid'),status=el('status');
const forms=Object.fromEntries(['avatar','portfolio'].map(kind=>[kind,{kind,file:el(kind+'-file'),choose:el(kind+'-choose'),preview:el(kind+'-preview'),upload:el(kind+'-upload'),prepared:null,requestId:null,previewUrl:null,epoch:0}]));
let ready=false,busy=false,selected=new Set(),publishedIds=new Set(),urls=[],selectionRequest=null;
function msg(t){if(guard.current())status.textContent=t;}
function clearURLs(){for(const x of urls)URL.revokeObjectURL(x);urls=[];}
function clearForm(f){f.epoch++;f.prepared=null;f.requestId=null;f.file.value='';if(f.previewUrl)URL.revokeObjectURL(f.previewUrl);f.previewUrl=null;f.preview.hidden=true;if(f.kind==='portfolio'){el('portfolio-details').hidden=true;el('caption').value='';}}
function dirty(){return selected.size!==publishedIds.size||[...selected].some(id=>!publishedIds.has(id));}
function buttons(){for(const f of Object.values(forms)){f.file.disabled=f.choose.disabled=!ready||busy;f.upload.disabled=!ready||busy||!f.prepared;}publish.disabled=!ready||busy||!dirty();el('caption').disabled=busy;for(const choice of grid.querySelectorAll('input'))choice.disabled=!ready||busy;}
async function auth(){const r=await s.auth.getSession();if(!guard.current()||!r.data?.session?.access_token)throw Error('session');return r.data.session.access_token;}
async function call(payload,binary=false){const token=await auth();const r=await fetch(endpoint,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({specialist_id:ID,...payload}),cache:'no-store',signal:AbortSignal.timeout(25000)});if(!guard.current()||!r.ok){let error='unavailable';try{error=(await r.json()).error||error;}catch{}throw Error(error);}return binary?r.blob():r.json();}
async function rpc(name,args){const r=await s.rpc(name,args);if(!guard.current()||r.error)throw Error('operation_not_confirmed');return r.data;}
async function prepareImage(blob,type){
 const image=await createImageBitmap(blob);try{const max=type==='avatar'?768:1600,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 if(type==='avatar'){const side=Math.min(image.width,image.height);canvas.width=canvas.height=Math.min(max,side);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,canvas.width,canvas.height);}
 else{const scale=Math.min(1,max/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);}
 let out=await new Promise(ok=>canvas.toBlob(ok,'image/webp',.84));if(!out||out.size>5242880)out=await new Promise(ok=>canvas.toBlob(ok,'image/webp',.65));if(!out||out.size>5242880||out.type!=='image/webp')throw Error('size');return out;
 }finally{image.close();}
}
function b64(blob){return new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result).split(',')[1]);reader.onerror=no;reader.readAsDataURL(blob);});}
async function regenerate(f){const file=f.file.files?.[0];clearForm(f);const current=f.epoch;buttons();if(!file)return;
 try{const img=await prepareImage(file,f.kind);if(current!==f.epoch||!guard.current())return;f.prepared=img;f.requestId=crypto.randomUUID();f.previewUrl=URL.createObjectURL(img);f.preview.src=f.previewUrl;f.preview.hidden=false;if(f.kind==='avatar'){el('avatar').hidden=true;el('avatar-empty').hidden=true;}if(f.kind==='portfolio')el('portfolio-details').hidden=false;msg(f.kind==='avatar'?'Нажмите «Сохранить аватар».':'Изображение подготовлено. Нажмите «Загрузить работу».');}
 catch{if(current===f.epoch&&guard.current())msg('Не удалось обработать изображение. Попробуйте другое фото.');}buttons();}
async function fillImage(img,p){try{const bytes=await call({action:'owner_image',media_id:p.id},true);if(!guard.current()||!img.isConnected)return false;const u=URL.createObjectURL(bytes);urls.push(u);img.src=u;if(img.parentElement?.tagName==='A')img.parentElement.href=u;return true;}catch{return false;}}
async function loadPhotos(preserve=false){
 const options=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});if(!Array.isArray(options))throw Error('photos');
 const published=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});if(published?.profile_id!==ID)throw Error('profile');
 publishedIds=new Set((published.photos||[]).map(x=>x.id));if(!preserve)selected=new Set(publishedIds);
 const valid=options.filter(p=>UUID.test(p.id)&&['avatar','portfolio'].includes(p.kind));
 clearURLs();grid.replaceChildren();const avatar=el('avatar');avatar.hidden=true;el('avatar-empty').hidden=false;
 const shownAvatar=valid.find(p=>p.kind==='avatar'&&selected.has(p.id));
 if(shownAvatar&&await fillImage(avatar,shownAvatar)){avatar.hidden=false;el('avatar-empty').hidden=true;}
 el('avatar-note').textContent=shownAvatar&&!publishedIds.has(shownAvatar.id)?'Новое фото загружено, но публикация ещё не подтверждена.':'После сохранения новое фото сразу заменит прежнее.';
 const portfolio=valid.filter(p=>p.kind==='portfolio');el('portfolio-empty').hidden=portfolio.length>0;
 for(const p of portfolio){if(!guard.current())return;const tile=document.createElement('div');tile.className='tile';const img=document.createElement('img');img.alt=p.caption||'Работа';const link=document.createElement('a');link.target='_blank';link.rel='noopener';link.setAttribute('aria-label','Открыть фото работы');link.append(img);tile.append(link);const choice=document.createElement('input');choice.type='checkbox';choice.checked=selected.has(p.id);choice.setAttribute('aria-label','Показать работу посетителям');choice.addEventListener('change',()=>{if(choice.checked)selected.add(p.id);else selected.delete(p.id);selectionRequest=null;buttons();},{signal:listener.signal});tile.append(choice);const caption=document.createElement('span');caption.textContent=p.caption||'Работа';tile.append(caption);grid.append(tile);await fillImage(img,p);}
 buttons();
}
async function saveSelection(state,ids){if(state.specialist_id!==ID||state.slug!==SLUG||!state.public_enabled||state.state!=='published')throw Error('profile');
 const signature=JSON.stringify([state.version,ids]);if(!selectionRequest||selectionRequest.signature!==signature)selectionRequest={signature,id:crypto.randomUUID()};
 const r=await rpc('publish_my_specialist_photos_v1',{p_specialist_id:ID,p_expected_version:state.version,p_request_id:selectionRequest.id,p_consent:true,p_photo_ids:ids});if(r.specialist_id!==ID||!r.published||!UUID.test(r.revision_id))throw Error('publish');
 const url=await confirmedDirectURL({id:ID,slug:SLUG,revision:r.revision_id,sessionCurrent:()=>guard.current()});const proof=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});
 if(!url||proof.profile_id!==ID||proof.revision_id!==r.revision_id||JSON.stringify(proof.photos.map(x=>x.id))!==JSON.stringify(ids))throw Error('verify');selectionRequest=null;}
async function saveAvatarOnly(id){
 const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});
 const current=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});
 if(current?.profile_id!==ID||current?.revision_id!==state.selected_revision_id||!Array.isArray(current.photos))throw Error('stale profile');
 const ids=[...current.photos.filter(p=>p.kind==='portfolio').map(p=>p.id),id];
 if(current.photos.some(p=>p.kind==='avatar'&&p.id===id)){return;}
 await saveSelection(state,ids);
}
async function uploadForm(f){if(busy||!ready||!f.prepared||!f.requestId)return;busy=true;buttons();msg('Загружаем в закрытое хранилище…');
 try{const x=await call({action:'upload',request_id:f.requestId,kind:f.kind,mime:f.prepared.type,caption:f.kind==='portfolio'?el('caption').value.trim():null,data:await b64(f.prepared)});if(x.status!=='ready'||x.kind!==f.kind||!UUID.test(x.id))throw Error('upload');
 if(f.kind==='avatar'){const items=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});await saveAvatarOnly(x.id);for(const p of items)if(p.kind==='avatar')selected.delete(p.id);selected.add(x.id);await loadPhotos(true);clearForm(f);msg('Аватар сохранён. Портфолио не изменено.');}else{selected.add(x.id);selectionRequest=null;await loadPhotos(true);clearForm(f);msg('Работа загружена. Нажмите «Сохранить портфолио».');}}
 catch{if(guard.current())msg(f.kind==='avatar'?'Сохранение аватара не подтверждено. Повторите с тем же файлом.':'Загрузка не подтверждена. Повторите с тем же файлом.');}finally{busy=false;buttons();}}
for(const f of Object.values(forms)){f.choose.addEventListener('click',()=>{if(!f.file.disabled&&guard.current())f.file.click();},{signal:listener.signal});f.file.addEventListener('change',()=>regenerate(f),{signal:listener.signal});f.upload.addEventListener('click',()=>uploadForm(f),{signal:listener.signal});}
publish.addEventListener('click',async()=>{if(busy||!ready||!dirty())return;busy=true;buttons();msg('Проверяем выбранные работы…');try{
 const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});
 const current=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});if(current?.profile_id!==ID||current?.revision_id!==state.selected_revision_id||!Array.isArray(current.photos))throw Error('stale profile');
 const options=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});
 const portfolioIds=options.filter(p=>p.kind==='portfolio'&&selected.has(p.id)).map(p=>p.id);
 const ids=[...current.photos.filter(p=>p.kind==='avatar').map(p=>p.id),...portfolioIds];await saveSelection(state,ids);
 await loadPhotos();msg('Портфолио сохранено.');}catch{if(guard.current())msg('Не удалось подтвердить публикацию портфолио. Обновите страницу.');}finally{busy=false;buttons();}},{signal:listener.signal});
async function init(){try{if(!guard.current())return;const cap=await rpc('get_my_specialist_upload_capability',{p_specialist_id:ID});if(!cap?.enabled)return;
 const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});if(!state.public_enabled||state.state!=='published'||state.specialist_id!==ID||state.slug!==SLUG)return;
 await call({action:'prepare'});await loadPhotos();if(!guard.current())return;ready=true;buttons();onReady();msg('Можно добавить фото.');}catch{if(guard.current())msg('Фото пока недоступны. Обновите страницу.');}}
void init();
return ()=>{alive=false;ready=false;busy=false;listener.abort();clearURLs();for(const f of Object.values(forms))clearForm(f);grid.replaceChildren();el('avatar').hidden=true;el('avatar-empty').hidden=false;buttons();};
}
