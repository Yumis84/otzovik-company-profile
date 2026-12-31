import {installValidation,validateForm,fieldError} from './account-specialist-ui.js';
import {prepareChannelValue,phoneValue,phoneDisplayValue} from './account-specialist-channel-rules.js';
import {context,rpc,message,status,sectionCurrent,sectionInvalidated,requireCurrent,onSectionInvalidation} from './account-specialist-api.js?v=2';
const form=document.getElementById('contacts-form'),fields=document.getElementById('fields');
let id,version=0,busy=false,ready=false,baseline='',snapshot=null;
installValidation(form);
const mapping={phone:'phone',email:'email',website:'website',area:'service_area',qualifications:'qualifications'};
const channelKinds=['max','telegram','whatsapp','vk','instagram'];
const reservedTelegram=new Set(['share','proxy','socks','login','joinchat','addstickers','addemoji','boost','giftcode','invoice','iv','c','s','bg','contact','confirmphone','setlanguage','auth','call','addlist','m','web','nft','auction','addtheme']);
const reservedVk=new Set(['away','away.php','login','oauth','share','cc','im','feed','settings','search','apps']);
const reservedInstagram=new Set(['accounts','explore','reels','reel','stories','direct','p','about','legal','developer','challenge','privacy','terms']);
const el=id=>document.getElementById(id);
function publicPhone(value){let s=String(value??'').trim().replace(/[\s()-]/g,'');if(/^8[0-9]{10}$/.test(s))s='+7'+s.slice(1);else if(/^7[0-9]{10}$/.test(s))s='+'+s;if(!/^\+[1-9][0-9]{7,14}$/.test(s))throw Error('Укажите полный номер с кодом страны.');return s;}
function publicEmail(value){const s=String(value??'').trim();if(s.length>320||!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:[.][A-Za-z0-9-]+)+$/.test(s))throw Error('Укажите действующий e-mail.');return s;}
function normalizeMessenger(kind,value){
 let s=String(value??'').trim();if(!s)return null;
 if(kind==='whatsapp'){const m=/^(?:https:\/\/)?wa[.]me\/([1-9][0-9]{7,14})\/?$/.exec(s);return 'https://wa.me/'+(m?m[1]:publicPhone(s).slice(1));}
 if(kind==='telegram'){
  const direct=/^(?:https:\/\/)?(?:t[.]me|telegram[.]me)\/(\+[1-9][0-9]{7,14})\/?$/.exec(s);if(direct)return 'https://t.me/'+direct[1];
  if(/^\+?[0-9\s()-]+$/.test(s))return 'https://t.me/'+publicPhone(s);
  const x=/^(?:@|(?:https:\/\/)?(?:t[.]me|telegram[.]me)\/)?([A-Za-z][A-Za-z0-9_]{0,31})\/?$/.exec(s);const k=x?.[1]?.toLowerCase();if(k&&!reservedTelegram.has(k))return 'https://t.me/'+k;
  throw Error('Введите номер, @имя или персональную ссылку Telegram.');
 }
 if(kind==='max'){const m=/^https:\/\/max[.]ru\/u\/([A-Za-z0-9_-]{1,250})\/?$/.exec(s);if(m)return 'https://max.ru/u/'+m[1];throw Error('Вставьте персональную ссылку из MAX (https://max.ru/u/…).');}
 if(kind==='vk'){if(/^[1-9][0-9]{0,19}$/.test(s))s='id'+s;const m=/^(?:(?:https:\/\/)?(?:vk[.]com|m[.]vk[.]com)\/)?([A-Za-z0-9_.-]{1,80})\/?$/.exec(s);const k=m?.[1]?.toLowerCase();if(k&&/[a-z0-9]/.test(k)&&!reservedVk.has(k)&&!['vk.com','m.vk.com'].includes(k))return 'https://vk.com/'+k;throw Error('Введите ник, ID или прямую ссылку ВКонтакте.');}
 if(kind==='instagram'){const m=/^(?:https:\/\/)?(?:www[.])?instagram[.]com\/([A-Za-z0-9._]{1,30})\/?$/.exec(s);const k=m?.[1]?.toLowerCase();if(k&&!reservedInstagram.has(k))return 'https://www.instagram.com/'+k+'/';throw Error('Вставьте ссылку на профиль Instagram.');}
 throw Error('Неизвестный тип ссылки.');
}
function showMessenger(kind=null){for(const k of channelKinds){const panel=el('messenger-'+k),btn=form.querySelector('[data-contact-kind="'+k+'"]');panel.hidden=k!==kind;btn.setAttribute('aria-expanded',String(k===kind));}}
function refreshMessengerButtons(){for(const k of channelKinds){const btn=form.querySelector('[data-contact-kind="'+k+'"]'),saved=!!snapshot?.public_messengers?.[k];btn.classList.toggle('has-value',saved);const label=btn.querySelector('.messenger-name')?.textContent||k;btn.setAttribute('aria-label',(saved?'Изменить ':'Добавить ')+label+(saved?', заполнено':''));btn.title=saved?'Заполнено':'';}}
for(const k of channelKinds){const btn=form.querySelector('[data-contact-kind="'+k+'"]'),input=el('contact-'+k),clear=form.querySelector('[data-clear-kind="'+k+'"]');btn.onclick=()=>{const open=el('messenger-'+k).hidden;showMessenger(open?k:null);if(open)input.focus();else refreshMessengerButtons();};clear.onclick=()=>{input.value='';input.setCustomValidity('');input.removeAttribute('aria-invalid');refreshMessengerButtons();showMessenger(null);};}
const messengerAnchor=form.querySelector('.messenger-popover-anchor');
function dismissMessenger(returnFocus=false,deferHighlight=false){if(busy)return;const expanded=messengerAnchor?.querySelector('[data-contact-kind][aria-expanded="true"]');if(!expanded)return;showMessenger(null);if(!deferHighlight)refreshMessengerButtons();if(returnFocus)expanded.focus();}
messengerAnchor?.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dismissMessenger(true);return;}if(event.key==='Enter'&&!event.isComposing&&event.target.matches('textarea[id^="contact-"]')){event.preventDefault();const close=event.target.closest('.messenger-field')?.querySelector('[data-close-kind]');if(close)void saveOneMessenger(close);}});
let messengerFlight=null;
function playMessengerFlight(close){
 messengerFlight?.remove();messengerFlight=null;
 if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const filled=channelKinds.filter(kind=>!!snapshot?.public_messengers?.[kind]);if(!filled.length)return;
 const a=close.getBoundingClientRect();if(!a.width||!a.height)return;const x=a.left+a.width/2,y=a.top+a.height/2;
 const layer=document.createElement('span');layer.className='messenger-flight-layer';layer.setAttribute('aria-hidden','true');
 const colors={max:'#7460e5',telegram:'#2799db',whatsapp:'#21a663',vk:'#1688ed',instagram:'#d3468a'};
 const w=globalThis.innerWidth||360;
 for(const kind of filled){
  const target=messengerAnchor.querySelector('[data-contact-kind="'+kind+'"] .messenger-badge');if(!target)continue;
  const b=target.getBoundingClientRect();if(!b.width||!b.height)continue;
  const tileX=b.left+b.width/2,tileY=b.top+b.height/2,dx=tileX-x,dy=tileY-y;
  const side=dx<0?-1:1,midX=Math.max(16,Math.min(w-16,x+dx*.60+side*22))-x,midY=-Math.min(42,Math.max(14,y-14));
  const group=document.createElement('span');group.className='messenger-flight-group';
  for(const [key,value] of [['--sx',x+'px'],['--sy',y+'px'],['--dx',dx+'px'],['--dy',dy+'px'],['--mx',midX+'px'],['--my',midY+'px']])group.style.setProperty(key,value);
  group.style.setProperty('--trail',colors[kind]);
  for(let i=0;i<3;i++){const dot=document.createElement('span');dot.className='messenger-flight-trail';dot.style.setProperty('--delay',(i*.045)+'s');group.append(dot);}
  const icon=document.createElement('span');icon.className='messenger-flight-icon';icon.append(target.cloneNode(true));group.append(icon);layer.append(group);
 }
 if(!layer.childElementCount)return;form.append(layer);messengerFlight=layer;
 setTimeout(()=>{if(messengerFlight!==layer)return;refreshMessengerButtons();for(const kind of filled){const tile=messengerAnchor.querySelector('[data-contact-kind="'+kind+'"]');if(snapshot?.public_messengers?.[kind]&&tile){tile.classList.remove('messenger-arrived');void tile.offsetWidth;tile.classList.add('messenger-arrived');setTimeout(()=>tile.classList.remove('messenger-arrived'),250);}}},560);
 setTimeout(()=>{layer.remove();if(messengerFlight===layer)messengerFlight=null;},730);return true;
}
messengerAnchor?.addEventListener('click',event=>{const close=event.target.closest('[data-close-kind]');if(close)void saveOneMessenger(close);});
document.addEventListener('pointerdown',event=>{if(messengerAnchor&&!messengerAnchor.contains(event.target))dismissMessenger();});
function values(){
 const args={p_work_formats:[...form.querySelectorAll('[name=format]:checked')].map(x=>x.value),p_publish_phone:el('publish-phone').checked,p_publish_email:el('publish-email').checked,p_messengers:{}};
 for(const [key,prop] of Object.entries(mapping))args['p_'+prop]=(key==='phone'?phoneValue(el(key).value):el(key).value.trim())||null;
 // A default checkmark is only an intent; an empty contact is never published.
 args.p_publish_phone=args.p_publish_phone&&!!args.p_phone;args.p_publish_email=args.p_publish_email&&!!args.p_email;
 for(const k of channelKinds){const input=el('contact-'+k);try{const href=normalizeMessenger(k,input.value);if(href)args.p_messengers[k]=href;}catch(e){showMessenger(k);fieldError(input,e.message);throw e;}}
 return args;
}
const sameFormats=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const sameMessengers=(a,b)=>channelKinds.every(k=>(a?.[k]??null)===(b?.[k]??null));
function expectedPublic(args){let phone=null,email=null;if(args.p_publish_phone){try{phone=publicPhone(args.p_phone);}catch(e){fieldError(el('phone'),e.message);throw e;}}if(args.p_publish_email){try{email=publicEmail(args.p_email);}catch(e){fieldError(el('email'),e.message);throw e;}}return {phone,email,messengers:args.p_messengers};}
const validSettings=data=>!!data&&data.specialist_id===id&&data.contact_visibility==='private'&&Number.isInteger(data.version)&&data.version>=0&&Array.isArray(data.work_formats);
function matchesPublic(data,args,want){return !!data&&sameFormats(data.public_work_formats,args.p_work_formats)&&(data.public_phone??null)===want.phone&&(data.public_email??null)===want.email&&sameMessengers(data.public_messengers,want.messengers);}
function messengerMap(value){const out={};for(const k of channelKinds){if(value?.[k])out[k]=value[k];}return out;}
function oneMessengerMatches(data,previous,links){
 if(!validSettings(data)||data.version!==previous.version+1||!sameMessengers(data.public_messengers,links))return false;
 if(!sameFormats(data.work_formats,previous.work_formats)||JSON.stringify(data.public_work_formats??null)!==JSON.stringify(previous.public_work_formats??null))return false;
 return ['phone','email','website','service_area','qualifications','public_phone','public_email'].every(k=>(data[k]??null)===(previous[k]??null));
}
async function saveOneMessenger(close){
 if(busy||!ready||!snapshot||!id||!sectionCurrent()||fields.dataset.uncertain)return;
 const kind=close.dataset.closeKind;if(!channelKinds.includes(kind))return;
 const input=el('contact-'+kind);let href;try{href=normalizeMessenger(kind,input.value);input.setCustomValidity('');input.removeAttribute('aria-invalid');}catch(e){fieldError(input,e.message);status(e.message);return;}
 const previous=snapshot,links=messengerMap(previous.public_messengers),old=links[kind]??null;
 if(href===old){const flying=playMessengerFlight(close);dismissMessenger(true,!!flying);return;}
 if(href)links[kind]=href;else delete links[kind];
 const args={p_specialist_id:id,p_kind:kind,p_href:href,p_version:previous.version,p_publish:true};
 busy=true;fields.disabled=true;form.setAttribute('aria-busy','true');status('Сохраняем ссылку…');let confirmed=false;
 try{
  let saved;try{saved=await rpc('save_my_specialist_messenger_v1',args);requireCurrent();}
  catch(e){requireCurrent();try{saved=await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();}catch{requireCurrent();fields.dataset.uncertain='true';throw Error('Не удалось проверить сохранение ссылки. Обновите страницу.');}if(validSettings(saved)&&saved.version===previous.version)throw e;}
  if(!oneMessengerMatches(saved,previous,links)){fields.dataset.uncertain='true';throw Error('Контакты изменились или сохранение не подтверждено. Обновите страницу.');}
  snapshot=saved;version=saved.version;input.value=saved.public_messengers?.[kind]??'';
  const baseArgs=JSON.parse(baseline);baseArgs.p_messengers=messengerMap(saved.public_messengers);baseline=JSON.stringify(baseArgs);confirmed=true;
  status(href?'Ссылка сохранена и доступна в публичном профиле.':'Ссылка удалена из публичного профиля.');
 }catch(e){if(sectionCurrent())status(message(e));}
 finally{busy=false;fields.disabled=!sectionCurrent()||fields.dataset.uncertain==='true';form.removeAttribute('aria-busy');}
 if(confirmed&&sectionCurrent()){const flying=playMessengerFlight(close);dismissMessenger(true,!!flying);}
}
function matchesSaved(data,args,want,previous){return validSettings(data)&&data.version>previous&&sameFormats(data.work_formats,args.p_work_formats)&&matchesPublic(data,args,want)&&Object.entries(mapping).every(([key,prop])=>(data[prop]??null)===(args['p_'+prop]??null));}
function fill(data){requireCurrent();if(!validSettings(data))throw Error('Не удалось подтвердить настройки специалиста.');version=data.version;for(const [key,prop] of Object.entries(mapping))el(key).value=key==='phone'?phoneDisplayValue(data[prop]):data[prop]??'';for(const c of form.querySelectorAll('[name=format]'))c.checked=data.work_formats.includes(c.value);el('publish-phone').checked=!phoneValue(data.phone??'')||!!data.public_phone;el('publish-email').checked=!String(data.email??'').trim()||!!data.public_email;for(const k of channelKinds)el('contact-'+k).value=data.public_messengers?.[k]??'';snapshot=data;refreshMessengerButtons();showMessenger(null);baseline=JSON.stringify(values());}
onSectionInvalidation(()=>{id=null;ready=false;baseline='';snapshot=null;version=0;form.reset();fields.disabled=true;fields.dataset.uncertain='true';});
const phone=el('phone');phone.autocomplete='tel';phone.onblur=()=>{if(!phone.value.trim())phone.value='+7';};
// Separate save actions use the same verified snapshot/version and never submit other drafts.
async function saveScoped(op,args,previous,accept){
 let saved;try{saved=await rpc(op,args);requireCurrent();}
 catch(e){requireCurrent();try{saved=await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();}catch{requireCurrent();fields.dataset.uncertain='true';throw Error('Не удалось проверить сохранение. Обновите страницу.');}if(validSettings(saved)&&saved.version===previous.version)throw e;}
 if(!accept(saved)){fields.dataset.uncertain='true';throw Error('Контакты изменились или сохранение не подтверждено. Обновите страницу.');}
 return saved;
}
const sameValues=(a,b,keys)=>keys.every(k=>(a[k]??null)===(b[k]??null));
function startSave(){busy=true;fields.disabled=true;form.setAttribute('aria-busy','true');}
function finishSave(){busy=false;fields.disabled=!sectionCurrent()||fields.dataset.uncertain==='true';form.removeAttribute('aria-busy');}
function directStatus(text){el('direct-contact-status').textContent=text;}
async function saveDirectContacts(){
 if(!sectionCurrent()||busy||!id||!ready||!snapshot||fields.dataset.uncertain)return;
 const previous=snapshot,phone=phoneValue(el('phone').value)||null,email=el('email').value.trim()||null;
 const args={p_specialist_id:id,p_phone:phone,p_email:email,p_publish_phone:!!phone&&el('publish-phone').checked,p_publish_email:!!email&&el('publish-email').checked,p_version:previous.version,p_confirm:true};
 let want;try{want=expectedPublic(args);if(!el('email').checkValidity()){fieldError(el('email'),'Укажите действующий e-mail.');return;}}catch(e){directStatus(e.message);return;}
 const matchesTarget=data=>(data.phone??null)===phone&&(data.email??null)===email&&(data.public_phone??null)===want.phone&&(data.public_email??null)===want.email;
 if(matchesTarget(previous)){directStatus('Контакты сохранены.');return;}
 startSave();directStatus('Сохраняем…');
 try{
  const saved=await saveScoped('save_my_specialist_phone_email_v1',args,previous,data=>validSettings(data)&&data.version===previous.version+1&&matchesTarget(data)&&sameValues(data,previous,['website','service_area','qualifications'])&&sameFormats(data.work_formats,previous.work_formats)&&JSON.stringify(data.public_work_formats??null)===JSON.stringify(previous.public_work_formats??null)&&sameMessengers(data.public_messengers,previous.public_messengers));
  requireCurrent();snapshot=saved;version=saved.version;el('phone').value=phoneDisplayValue(saved.phone);el('email').value=saved.email??'';
  el('publish-phone').checked=!phoneValue(saved.phone??'')||!!saved.public_phone;el('publish-email').checked=!String(saved.email??'').trim()||!!saved.public_email;
  const baseArgs=JSON.parse(baseline);Object.assign(baseArgs,{p_phone:saved.phone??null,p_email:saved.email??null,p_publish_phone:!!saved.public_phone,p_publish_email:!!saved.public_email});baseline=JSON.stringify(baseArgs);
  directStatus('Телефон и e-mail сохранены.');
 }catch(e){if(sectionCurrent())directStatus(message(e));}finally{finishSave();}
}
el('save-direct-contacts').onclick=()=>void saveDirectContacts();
for(const key of ['phone','email'])el(key).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void saveDirectContacts();}});
form.onsubmit=async e=>{
 e.preventDefault();if(!sectionCurrent()||busy||!id||!ready||!snapshot||fields.dataset.uncertain)return;
 const previous=snapshot,formats=[...form.querySelectorAll('[name=format]:checked')].map(x=>x.value),area=el('area').value.trim()||null,qualifications=el('qualifications').value.trim()||null;
 if((area?.length??0)>300){fieldError(el('area'),'Не более 300 символов.');return;}if((qualifications?.length??0)>2000){fieldError(el('qualifications'),'Не более 2000 символов.');return;}
 const args={p_specialist_id:id,p_phone:previous.phone??null,p_email:previous.email??null,p_website:previous.website??null,p_work_formats:formats,p_service_area:area,p_qualifications:qualifications,p_version:previous.version,p_publish_formats:true};
 const matchesTarget=data=>sameFormats(data.work_formats,formats)&&sameFormats(data.public_work_formats,formats)&&(data.service_area??null)===area&&(data.qualifications??null)===qualifications;
 if(matchesTarget(previous)){status('Форматы работы и информация сохранены.');return;}
 startSave();status('Сохраняем…');
 try{
  const saved=await saveScoped('save_my_specialist_settings_public_formats_v1',args,previous,data=>validSettings(data)&&data.version===previous.version+1&&matchesTarget(data)&&sameValues(data,previous,['phone','email','public_phone','public_email','website'])&&sameMessengers(data.public_messengers,previous.public_messengers));
  requireCurrent();snapshot=saved;version=saved.version;const baseArgs=JSON.parse(baseline);Object.assign(baseArgs,{p_work_formats:formats,p_service_area:area,p_qualifications:qualifications});baseline=JSON.stringify(baseArgs);status('Форматы работы и информация сохранены.');
 }catch(e){if(sectionCurrent())status(message(e));}finally{finishSave();}
};
const retry=document.createElement('button');retry.type='button';retry.id='retry-contacts';retry.textContent='Повторить загрузку контактов';retry.hidden=true;el('status').after(retry);let loading=false;async function initialize(){if(sectionInvalidated()||loading||ready)return;loading=true;retry.disabled=true;try{if(!id)id=await context('contacts');requireCurrent();const data=await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();if(!validSettings(data))throw Error('Не удалось загрузить настройки. Повторите попытку.');fill(data);ready=true;fields.disabled=false;retry.hidden=true;status('Укажите контакты и выберите, какие показать посетителям.');}catch(e){fields.disabled=true;if(sectionInvalidated())return;retry.hidden=false;status(message(e));}finally{loading=false;retry.disabled=sectionInvalidated();}}retry.onclick=initialize;await initialize();
