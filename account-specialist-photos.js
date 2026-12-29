import{confirmedDirectURL}from'./account-specialist-direct-publish.js';
const BASE='https://rzhlcszqtuhkhfibygnk.supabase.co',KEY='sb_publishable_yhqWJ1eWUznBkqKwPogTrw_xCdCbFA-',endpoint=BASE+'/functions/v1/specialist-media-direct-v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function mountSpecialistPhotos({client:s,sessionCurrent,profileId:ID,slug:SLUG,onReady=()=>{},onAvatar=()=>{}}){
if(!UUID.test(ID)||!/^([a-z0-9][a-z0-9-]{1,61}[a-z0-9])$/.test(SLUG)||typeof sessionCurrent!=='function')throw Error('profile');
let alive=true;const listener=new AbortController();const guard={current:()=>alive&&sessionCurrent()};const el=id=>document.getElementById(id),publish=el('publish'),grid=el('grid'),status=el('status');
const forms=Object.fromEntries(['avatar','portfolio'].map(kind=>[kind,{kind,file:el(kind+'-file'),choose:el(kind+'-choose'),preview:el(kind+'-preview'),upload:el(kind+'-upload'),prepared:null,requestId:null,previewUrl:null,epoch:0}]));
let imageEpoch=0,mediaOptions=[],imageCache=new Map(),canHardDelete=false,ready=false,busy=false,processingAvatar=false,selected=new Set(),publishedIds=new Set(),urls=[],selectionRequest=null;
function msg(t){if(guard.current())status.textContent=t;}
function clearURLs(){imageEpoch++;for(const x of urls)URL.revokeObjectURL(x);urls=[];imageCache.clear();onAvatar(null);}
function clearForm(f){f.epoch++;f.prepared=null;f.requestId=null;f.file.value='';if(f.previewUrl)URL.revokeObjectURL(f.previewUrl);f.previewUrl=null;f.preview.hidden=true;if(f.kind==='avatar')f.upload.hidden=true;if(f.kind==='portfolio'){el('portfolio-details').hidden=true;el('caption').value='';}}
function dirty(){return selected.size!==publishedIds.size||[...selected].some(id=>!publishedIds.has(id));}
function updateCount(){const p=mediaOptions.filter(x=>x.kind==='portfolio');const n=p.filter(x=>publishedIds.has(x.id)).length;const marked=p.filter(x=>selected.has(x.id)).length;el('portfolio-count').textContent='Загружено: '+p.length+' · На странице: '+n+(marked!==n?' · Выбрано: '+marked:'');}
function buttons(){const locked=busy||processingAvatar;for(const f of Object.values(forms)){f.file.disabled=f.choose.disabled=!ready||locked;f.upload.disabled=!ready||locked||!f.prepared;}publish.disabled=!ready||locked||!dirty();el('caption').disabled=locked;el('avatar-delete').disabled=!ready||locked;for(const choice of grid.querySelectorAll('input,button'))choice.disabled=!ready||locked;updateCount();}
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
let cancelCrop=null;
async function cropAvatar(file){
 const image=await createImageBitmap(file);if(!guard.current()){image.close();return null;}
 const dialog=el('avatar-crop'),canvas=el('crop-canvas'),zoom=el('crop-zoom'),apply=el('crop-apply'),cancel=el('crop-cancel');
 if(typeof dialog.showModal!=='function'){image.close();throw Error('crop unavailable');}
 const ctx=canvas.getContext('2d',{alpha:false}),base=Math.min(image.width,image.height),stageW=320,stageH=384,frame=256,insetX=(stageW-frame)/2,insetY=(stageH-frame)/2;
 let cx=image.width/2,cy=image.height/2,scale=1,done=false;
 zoom.value='1';apply.disabled=false;
 const hooks=new AbortController();
 const signal=hooks.signal;
 const square=()=>{const side=base/scale;cx=Math.max(side/2,Math.min(image.width-side/2,cx));cy=Math.max(side/2,Math.min(image.height-side/2,cy));return {side,x:cx-side/2,y:cy-side/2};};
 const draw=()=>{const q=square(),ratio=frame/q.side;ctx.fillStyle='#e6e8eb';ctx.fillRect(0,0,stageW,stageH);ctx.fillStyle='#fff';ctx.fillRect(insetX,insetY,frame,frame);ctx.drawImage(image,insetX-q.x*ratio,insetY-q.y*ratio,image.width*ratio,image.height*ratio);ctx.fillStyle='rgba(0,0,0,.42)';ctx.fillRect(0,0,stageW,insetY);ctx.fillRect(0,insetY+frame,stageW,insetY);ctx.fillRect(0,insetY,insetX,frame);ctx.fillRect(insetX+frame,insetY,insetX,frame);ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=3;ctx.strokeRect(insetX,insetY,frame,frame);ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.strokeRect(insetX,insetY,frame,frame);};
 return new Promise((resolve,reject)=>{
  const finish=(blob=null,error=null)=>{if(done)return;done=true;hooks.abort();cancelCrop=null;image.close();if(dialog.open)dialog.close();error?reject(error):resolve(blob);};cancelCrop=()=>finish();
  zoom.addEventListener('input',()=>{scale=Math.max(1,Math.min(3,Number(zoom.value)||1));draw();},{signal});
  const touchPoints=new Map();
  const touchPair=()=>Array.from(touchPoints.values()).slice(0,2);
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0||touchPoints.size>=2)return;touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture?.(e.pointerId);},{signal});
  canvas.addEventListener('pointermove',e=>{
   if(!touchPoints.has(e.pointerId)||done)return;
   const before=touchPair();touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=touchPair(),rect=canvas.getBoundingClientRect();
   if(rect.width<1||rect.height<1)return;
   const oldSide=base/scale,fw=rect.width*frame/stageW,fh=rect.height*frame/stageH;
   if(before.length===1){cx-=(after[0].x-before[0].x)*oldSide/fw;cy-=(after[0].y-before[0].y)*oldSide/fh;}
   else{
    const oldGap=gap(...before),newGap=gap(...after);if(oldGap<2||newGap<2)return;
    const a=mid(...before),b=mid(...after);scale=Math.max(1,Math.min(3,scale*newGap/oldGap));const side=base/scale;
    cx+=(a.x-rect.left-rect.width/2)*oldSide/fw-(b.x-rect.left-rect.width/2)*side/fw;
    cy+=(a.y-rect.top-rect.height/2)*oldSide/fh-(b.y-rect.top-rect.height/2)*side/fh;
    zoom.value=String(scale);
   }
   draw();
  },{signal});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{touchPoints.delete(e.pointerId);},{signal});
  cancel.addEventListener('click',()=>finish(),{signal});dialog.addEventListener('cancel',e=>{e.preventDefault();finish();},{signal});dialog.addEventListener('close',()=>finish(),{signal});
  apply.addEventListener('click',async()=>{if(done||!guard.current())return;apply.disabled=true;try{const q=square(),out=document.createElement('canvas'),size=Math.min(768,Math.max(1,Math.round(q.side)));out.width=out.height=size;const g=out.getContext('2d',{alpha:false});g.fillStyle='#fff';g.fillRect(0,0,size,size);g.drawImage(image,q.x,q.y,q.side,q.side,0,0,size,size);let blob=await new Promise(ok=>out.toBlob(ok,'image/webp',.84));if(!blob||blob.size>5242880)blob=await new Promise(ok=>out.toBlob(ok,'image/webp',.65));if(!blob||blob.type!=='image/webp'||blob.size>5242880)throw Error('size');finish(blob);}catch(e){finish(null,e);}},{signal});
  try{draw();dialog.showModal();}catch(e){finish(null,e);}
 });
}

async function regenerate(f){const file=f.file.files?.[0];clearForm(f);const current=f.epoch;if(f.kind==='avatar')processingAvatar=!!file;buttons();if(!file)return;
 try{const img=f.kind==='avatar'?await cropAvatar(file):await prepareImage(file,f.kind);if(!img){if(f.kind==='avatar')processingAvatar=false;buttons();return;}if(current!==f.epoch||!guard.current())return;f.prepared=img;f.requestId=crypto.randomUUID();f.previewUrl=URL.createObjectURL(img);f.preview.src=f.previewUrl;f.preview.hidden=false;if(f.kind==='avatar'){el('avatar').hidden=true;el('avatar-empty').hidden=true;el('avatar-note').textContent='Обрабатываем и сохраняем новое фото…';}if(f.kind==='portfolio')el('portfolio-details').hidden=false;if(f.kind==='avatar'){processingAvatar=false;await uploadForm(f);return;}msg('Изображение подготовлено. Нажмите «Загрузить работу».');}
 catch{if(current===f.epoch&&guard.current()){if(f.kind==='avatar'){processingAvatar=false;el('avatar-note').textContent='Не удалось обработать. Выберите другое фото.';}msg('Не удалось обработать изображение. Попробуйте другое фото.');}}buttons();}
let previewIndex=0,previewItems=[];
function showPreview(index){previewIndex=(index+previewItems.length)%previewItems.length;const item=previewItems[previewIndex];if(!item)return;el('preview-image').src=item.url;el('preview-image').alt=item.alt;el('preview-caption').textContent=item.alt+' · '+(previewIndex+1)+'/'+previewItems.length;el('preview-prev').hidden=el('preview-next').hidden=previewItems.length<2;}
function previewMedia(id,event){const dialog=el('specialist-photo-preview');if(typeof dialog.showModal!=='function')return;previewItems=mediaOptions.filter(p=>p.kind==='portfolio'||selected.has(p.id)).filter(p=>imageCache.has(p.id)).map(p=>({id:p.id,url:imageCache.get(p.id),alt:p.caption||(p.kind==='avatar'?'Основное фото':'Работа')}));const index=previewItems.findIndex(x=>x.id===id);if(index<0)return;event.preventDefault();showPreview(index);if(!dialog.open)dialog.showModal();}
el('preview-close').addEventListener('click',()=>el('specialist-photo-preview').close(),{signal:listener.signal});el('preview-prev').addEventListener('click',()=>showPreview(previewIndex-1),{signal:listener.signal});el('preview-next').addEventListener('click',()=>showPreview(previewIndex+1),{signal:listener.signal});el('specialist-photo-preview').addEventListener('click',e=>{if(e.target===el('specialist-photo-preview'))el('specialist-photo-preview').close();},{signal:listener.signal});
el('avatar-link').addEventListener('click',e=>{const p=mediaOptions.find(p=>p.kind==='avatar'&&selected.has(p.id));if(p)previewMedia(p.id,e);},{signal:listener.signal});
async function fillImage(img,p,epoch){try{let u=imageCache.get(p.id);if(!u){const bytes=await call({action:'owner_image',media_id:p.id},true);if(!guard.current()||epoch!==imageEpoch||!img.isConnected)return false;u=URL.createObjectURL(bytes);urls.push(u);imageCache.set(p.id,u);}if(!guard.current()||epoch!==imageEpoch||!img.isConnected)return false;img.src=u;if(img.parentElement?.tagName==='A')img.parentElement.href=u;return true;}catch{return false;}}
async function loadPhotos(preserve=false){
 const epoch=++imageEpoch;
 const [options,published]=await Promise.all([rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID}),rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG})]);
 if(!guard.current()||epoch!==imageEpoch)return;if(!Array.isArray(options)||published?.profile_id!==ID)throw Error('photos');
 publishedIds=new Set((published.photos||[]).map(x=>x.id));if(!preserve)selected=new Set(publishedIds);
 const valid=options.filter(p=>UUID.test(p.id)&&['avatar','portfolio'].includes(p.kind));mediaOptions=valid;
 grid.replaceChildren();const avatar=el('avatar');avatar.hidden=true;el('avatar-empty').hidden=false;
 const shownAvatar=valid.find(p=>p.kind==='avatar'&&selected.has(p.id));
 el('avatar-delete').hidden=!shownAvatar;
 if(shownAvatar){void fillImage(avatar,shownAvatar,epoch).then(ok=>{if(ok&&guard.current()&&epoch===imageEpoch){avatar.hidden=false;el('avatar-empty').hidden=true;onAvatar(imageCache.get(shownAvatar.id));}});}else onAvatar(null);
 el('avatar-note').textContent='Выберите фото, настройте кадр — аватар сохранится автоматически.';
 const portfolio=valid.filter(p=>p.kind==='portfolio');el('portfolio-empty').hidden=portfolio.length>0;const jobs=[];
 for(const p of portfolio){if(!guard.current())return;const tile=document.createElement('div');tile.className='tile';const holder=document.createElement('div');holder.className='tile-photo';const img=document.createElement('img');img.alt=p.caption||'Работа';const link=document.createElement('a');link.target='_blank';link.rel='noopener';link.setAttribute('aria-label','Открыть фото работы');link.append(img);link.addEventListener('click',e=>previewMedia(p.id,e),{signal:listener.signal});holder.append(link);if(canHardDelete||publishedIds.has(p.id)){const del=document.createElement('button');del.type='button';del.className='media-delete';del.setAttribute('aria-label',canHardDelete?'Удалить фото работы':'Убрать работу с публичной страницы');del.addEventListener('click',()=>removeMedia(p.id,'portfolio'),{signal:listener.signal});holder.append(del);}tile.append(holder);const choice=document.createElement('input');choice.type='checkbox';choice.checked=selected.has(p.id);choice.setAttribute('aria-label','Показать работу посетителям');choice.addEventListener('change',()=>{if(choice.checked)selected.add(p.id);else selected.delete(p.id);selectionRequest=null;buttons();},{signal:listener.signal});tile.append(choice);const caption=document.createElement('span');caption.textContent=p.caption||'Работа';tile.append(caption);grid.append(tile);jobs.push(()=>fillImage(img,p,epoch));}
 buttons();
 let next=0;async function worker(){while(guard.current()&&epoch===imageEpoch&&next<jobs.length){const job=jobs[next++];await job();}}void Promise.allSettled(Array.from({length:Math.min(4,jobs.length)},worker));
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
async function uploadForm(f){if(busy||processingAvatar||!ready||!f.prepared||!f.requestId)return;busy=true;buttons();if(f.kind==='avatar'){f.upload.hidden=true;el('avatar-note').textContent='Сохраняем новое фото…';}msg('Загружаем в закрытое хранилище…');
 try{const x=await call({action:'upload',request_id:f.requestId,kind:f.kind,mime:f.prepared.type,caption:f.kind==='portfolio'?el('caption').value.trim():null,data:await b64(f.prepared)});if(x.status!=='ready'||x.kind!==f.kind||!UUID.test(x.id))throw Error('upload');
 if(f.kind==='avatar'){const items=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});await saveAvatarOnly(x.id);for(const p of items)if(p.kind==='avatar')selected.delete(p.id);selected.add(x.id);await loadPhotos(true);clearForm(f);el('avatar-note').textContent='Аватар сохранён.';msg('Аватар сохранён. Портфолио не изменено.');}else{selected.add(x.id);selectionRequest=null;await loadPhotos(true);clearForm(f);msg('Работа загружена. Нажмите «Сохранить портфолио».');}}
 catch{if(guard.current()){if(f.kind==='avatar'){f.upload.hidden=false;el('avatar-note').textContent='Сохранение не подтверждено. Повторите или выберите другое фото.';}msg(f.kind==='avatar'?'Сохранение аватара не подтверждено. Повторите с тем же файлом.':'Загрузка не подтверждена. Повторите с тем же файлом.');}}finally{busy=false;buttons();}}
for(const f of Object.values(forms)){f.choose.addEventListener('click',()=>{if(!f.file.disabled&&guard.current())f.file.click();},{signal:listener.signal});f.file.addEventListener('change',()=>regenerate(f),{signal:listener.signal});f.upload.addEventListener('click',()=>uploadForm(f),{signal:listener.signal});}
async function removeMedia(mediaId,kind){if(busy||processingAvatar||!ready||!guard.current()||!UUID.test(mediaId))return;const item=mediaOptions.find(p=>p.id===mediaId&&p.kind===kind);if(!item)return;const label=kind==='avatar'?'основное фото':'эту работу';const question=canHardDelete?'Удалить '+label+'? Другие фотографии останутся без изменений.':'Убрать '+label+' с публичной страницы? Сам файл пока останется в кабинете.';if(!confirm(question))return;
 busy=true;buttons();msg('Обновляем фото…');if(kind==='avatar')el('avatar-note').textContent='Обновляем основное фото…';
 try{const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});const current=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});if(current?.profile_id!==ID||current?.revision_id!==state.selected_revision_id||!Array.isArray(current.photos))throw Error('stale profile');
 if(current.photos.some(p=>p.id===mediaId))await saveSelection(state,current.photos.filter(p=>p.id!==mediaId).map(p=>p.id));
 if(canHardDelete){const result=await call({action:'delete_media',media_id:mediaId,confirm:true});if(result.deleted!==true||result.media_id!==mediaId)throw Error('delete');const cached=imageCache.get(mediaId);if(cached){URL.revokeObjectURL(cached);imageCache.delete(mediaId);urls=urls.filter(x=>x!==cached);}}
 selected.delete(mediaId);await loadPhotos(true);
 if(kind==='avatar')el('avatar-note').textContent=canHardDelete?'Основное фото удалено.':'Основное фото убрано из профиля.';msg(canHardDelete?'Фото удалено. Остальные фотографии сохранены.':'Фото убрано с публичной страницы.');}
 catch{if(guard.current()){if(kind==='avatar')el('avatar-note').textContent='Изменение не подтверждено. Повторите или обновите страницу.';msg('Изменение не подтверждено. Повторите или обновите страницу.');}}finally{busy=false;buttons();}}
el('avatar-delete').addEventListener('click',()=>{const p=mediaOptions.find(p=>p.kind==='avatar'&&selected.has(p.id));if(p)void removeMedia(p.id,'avatar');},{signal:listener.signal});
publish.addEventListener('click',async()=>{if(busy||processingAvatar||!ready||!dirty())return;busy=true;buttons();msg('Проверяем выбранные работы…');try{
 const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});
 const current=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});if(current?.profile_id!==ID||current?.revision_id!==state.selected_revision_id||!Array.isArray(current.photos))throw Error('stale profile');
 const options=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});
 const portfolioIds=options.filter(p=>p.kind==='portfolio'&&selected.has(p.id)).map(p=>p.id);
 const ids=[...current.photos.filter(p=>p.kind==='avatar').map(p=>p.id),...portfolioIds];await saveSelection(state,ids);
 await loadPhotos();msg('Портфолио сохранено.');}catch{if(guard.current())msg('Не удалось подтвердить публикацию портфолио. Обновите страницу.');}finally{busy=false;buttons();}},{signal:listener.signal});
async function init(){try{if(!guard.current())return;const [cap,state]=await Promise.all([rpc('get_my_specialist_upload_capability',{p_specialist_id:ID}),rpc('get_my_specialist_publication_v1',{p_specialist_id:ID})]);if(!cap?.enabled)return;canHardDelete=cap.deletions_enabled===true;
 if(!state.public_enabled||state.state!=='published'||state.specialist_id!==ID||state.slug!==SLUG)return;
 if(!guard.current())return;onReady();msg('Загружаем фотографии…');await loadPhotos();if(!guard.current())return;ready=true;buttons();msg('Можно добавить фото.');}catch{if(guard.current())msg('Фото пока недоступны. Обновите страницу.');}}
void init();
return ()=>{alive=false;ready=false;busy=false;processingAvatar=false;listener.abort();cancelCrop?.();const viewer=el('specialist-photo-preview');if(viewer.open)viewer.close();clearURLs();for(const f of Object.values(forms))clearForm(f);grid.replaceChildren();el('avatar').hidden=true;el('avatar-empty').hidden=false;buttons();};
}
