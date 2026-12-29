import{createClient}from'./supabase-sdk-2-115-0.js';
import{observePageSession}from'./account-session-guard.js';
import{confirmedDirectURL}from'./account-specialist-direct-publish.js';
const BASE='https://rzhlcszqtuhkhfibygnk.supabase.co',KEY='sb_publishable_yhqWJ1eWUznBkqKwPogTrw_xCdCbFA-',endpoint=BASE+'/functions/v1/specialist-media-direct-v1';
const ID='7ed5e57a-a5eb-4cd0-a080-e85fc2d25fae',SLUG='motorist',UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const s=createClient(BASE,KEY), el=id=>document.getElementById(id), file=el('file'),kind=el('kind'),preview=el('preview'),upload=el('upload'),publish=el('publish'),grid=el('grid'),status=el('status');
let ready=false,busy=false,prepared=null,requestId=null,selected=new Set(),urls=[],previewUrl=null,selectionRequest=null;
function msg(t){status.textContent=t;}
function clearURLs(){for(const x of urls)URL.revokeObjectURL(x);urls=[];}
function buttons(){file.disabled=!ready||busy;upload.disabled=!ready||busy||!prepared;publish.disabled=!ready||busy;kind.disabled=busy;}
const guard=observePageSession(s.auth,()=>{ready=false;busy=false;clearURLs();if(previewUrl)URL.revokeObjectURL(previewUrl);preview.hidden=true;grid.replaceChildren();el('avatar').hidden=true;buttons();msg('Сессия изменилась. Войдите заново.');});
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
let epoch=0;
async function regenerate(){const current=++epoch;prepared=null;requestId=null;preview.hidden=true;buttons();if(!file.files?.[0])return;try{const b=await prepareImage(file.files[0],kind.value);if(current!==epoch||!guard.current())return;prepared=b;requestId=crypto.randomUUID();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(b);preview.src=previewUrl;preview.hidden=false;msg('Изображение подготовлено. Нажмите «Загрузить фото».');}catch{msg('Не удалось обработать изображение. Попробуйте другое фото.');}buttons();}
file.addEventListener('change',regenerate);kind.addEventListener('change',regenerate);
async function loadPhotos(preserve=false){
 const options=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});
 if(!Array.isArray(options))throw Error('photos');
 const published=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});
 if(!preserve)selected=new Set((published?.photos||[]).map(x=>x.id));
 clearURLs();grid.replaceChildren();el('avatar').hidden=true;
 for(const p of options){if(!UUID.test(p.id)||!['avatar','portfolio'].includes(p.kind))continue;
 const tile=document.createElement('label');tile.className='tile';const img=document.createElement('img');img.alt=p.caption||'Фото';tile.append(img);
 const choice=document.createElement('input');choice.type=p.kind==='avatar'?'radio':'checkbox';if(p.kind==='avatar')choice.name='avatar';choice.checked=selected.has(p.id);choice.addEventListener('change',()=>{if(p.kind==='avatar'){for(const x of options)if(x.kind==='avatar')selected.delete(x.id);if(choice.checked)selected.add(p.id);}else if(choice.checked)selected.add(p.id);else selected.delete(p.id);selectionRequest=null;});tile.append(choice);const caption=document.createElement('span');caption.textContent=(p.kind==='avatar'?'Аватар: ':'Портфолио: ')+(p.caption||'Фото');tile.append(caption);grid.append(tile);
 try{const b=await call({action:'owner_image',media_id:p.id},true);if(!guard.current()||!img.isConnected)return;const u=URL.createObjectURL(b);urls.push(u);img.src=u;if(p.kind==='avatar'&&(published?.photos||[]).some(x=>x.id===p.id)){el('avatar').src=u;el('avatar').hidden=false;}}catch{}
 }
}
upload.addEventListener('click',async()=>{if(busy||!ready||!prepared||!requestId)return;busy=true;buttons();msg('Загружаем в закрытое хранилище…');try{const x=await call({action:'upload',request_id:requestId,kind:kind.value,mime:prepared.type,caption:el('caption').value.trim(),data:await b64(prepared)});if(x.status!=='ready'||!UUID.test(x.id))throw Error('upload');if(x.kind==='avatar'){const items=await rpc('get_my_specialist_direct_photo_options_v1',{p_specialist_id:ID});for(const p of items)if(p.kind==='avatar')selected.delete(p.id);}selected.add(x.id);selectionRequest=null;await loadPhotos(true);msg('Фото загружено и пока закрыто. Нажмите «Показать выбранные фото», чтобы опубликовать.');file.value='';prepared=null;requestId=null;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true;}catch(e){if(guard.current())msg('Загрузка не подтверждена. Повторите с тем же файлом.');}finally{busy=false;buttons();}});
publish.addEventListener('click',async()=>{if(busy||!ready)return;busy=true;buttons();msg('Проверяем выбранные фотографии…');try{const state=await rpc('get_my_specialist_publication_v1',{p_specialist_id:ID});if(state.specialist_id!==ID||state.slug!==SLUG||!state.public_enabled||state.state!=='published')throw Error('profile');
 const ids=[...selected];const signature=JSON.stringify([state.version,ids]);if(!selectionRequest||selectionRequest.signature!==signature)selectionRequest={signature,id:crypto.randomUUID()};
 const r=await rpc('publish_my_specialist_photos_v1',{p_specialist_id:ID,p_expected_version:state.version,p_request_id:selectionRequest.id,p_consent:true,p_photo_ids:ids});if(r.specialist_id!==ID||!r.published||!UUID.test(r.revision_id))throw Error('publish');
 const url=await confirmedDirectURL({id:ID,slug:SLUG,revision:r.revision_id,sessionCurrent:()=>guard.current()});const proof=await rpc('get_public_specialist_direct_photos_v1',{p_slug:SLUG});
 if(!url||proof.profile_id!==ID||proof.revision_id!==r.revision_id||JSON.stringify(proof.photos.map(x=>x.id))!==JSON.stringify(ids))throw Error('verify');selectionRequest=null;await loadPhotos();msg('Фотографии опубликованы. Проверьте публичную страницу.');}catch{if(guard.current())msg('Не удалось подтвердить публикацию фотографий. Обновите страницу.');}finally{busy=false;buttons();}});
async function init(){try{const a=await s.auth.getSession();if(!guard.observe(a.data?.session))return;if(!a.data?.session){location.replace('account-login.html?next='+encodeURIComponent('account-specialist-photo-pilot.html'));return;}const profiles=await rpc('get_my_specialists',{});const p=profiles.find(x=>x.id===ID&&x.slug===SLUG);if(!p)throw Error('owner');el('name').textContent=p.display_name;const cap=await rpc('get_my_specialist_upload_capability',{p_specialist_id:ID});if(!cap.enabled)throw Error('closed');await call({action:'prepare'});await loadPhotos();ready=true;buttons();msg('Можно добавить фото.');}catch{if(guard.current())msg('Тестовый профиль или загрузка пока недоступны.');}}
await init();