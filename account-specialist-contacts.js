import {installValidation,validateForm} from './account-specialist-ui.js';
import {prepareChannelValue,phoneValue,phoneDisplayValue} from './account-specialist-channel-rules.js';
import {context,rpc,message,status,sectionCurrent,sectionInvalidated,requireCurrent,onSectionInvalidation} from './account-specialist-api.js';
const form=document.getElementById('contacts-form'),fields=document.getElementById('fields');let id,version=0,busy=false,ready=false,baseline='';
installValidation(form);
onSectionInvalidation(()=>{id=null;ready=false;baseline='';version=0;form.reset();fields.disabled=true;fields.dataset.uncertain='true';});
const mapping={phone:'phone',email:'email',website:'website',area:'service_area',qualifications:'qualifications'};
function values(){const args={p_work_formats:[...form.querySelectorAll('[name=format]:checked')].map(x=>x.value)};for(const [key,prop] of Object.entries(mapping))args['p_'+prop]=(key==='phone'?phoneValue(document.getElementById(key).value):document.getElementById(key).value.trim())||null;return args;}
const validSettings=data=>!!data&&data.specialist_id===id&&data.contact_visibility==='private'&&Number.isInteger(data.version)&&data.version>=0&&Array.isArray(data.work_formats);
function fill(data){requireCurrent();if(!validSettings(data))throw Error('Не удалось подтвердить настройки специалиста.');version=data.version;for(const [key,prop] of Object.entries(mapping))document.getElementById(key).value=key==='phone'?phoneDisplayValue(data[prop]):data[prop]??'';for(const c of form.querySelectorAll('[name=format]'))c.checked=data.work_formats.includes(c.value);baseline=JSON.stringify(values());}
const phone=document.getElementById('phone');phone.autocomplete='tel';phone.onblur=()=>{if(!phone.value.trim())phone.value='+7';};
const website=document.getElementById('website');website.oninput=()=>{website.setCustomValidity('');website.removeAttribute('aria-invalid');};
form.onsubmit=async e=>{
 e.preventDefault();if(!sectionCurrent()||busy||!id||!ready||fields.dataset.uncertain)return;
 website.setCustomValidity('');website.removeAttribute('aria-invalid');
 const raw=prepareChannelValue(website.value);
 if(raw)try{const url=new URL(raw);if(url.protocol!=='https:'||!url.hostname||url.username||url.password||/[\x00-\x20\x7f]/.test(raw))throw Error();}catch{const text='Укажите полную ссылку на сайт, начинающуюся с https://.';website.setCustomValidity(text);website.setAttribute('aria-invalid','true');website.focus();website.reportValidity();status('Сайт: '+text);return;}
 if(!validateForm(form))return;
 website.value=raw;
 const args=values(),changed=JSON.stringify(args)!==baseline;
 busy=true;fields.disabled=true;form.setAttribute('aria-busy','true');status('Сохраняем…');
 try{
  if(changed){let saved,reconciled=false;try{saved=await rpc('save_my_specialist_settings',{p_specialist_id:id,p_version:version,...args});requireCurrent();}catch(e){requireCurrent();let checked;try{checked=await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();}catch{requireCurrent();fields.dataset.uncertain='true';throw Error('Не удалось проверить результат сохранения. Обновите страницу.');}if(validSettings(checked)&&checked.version===version)throw e;saved=checked;reconciled=true;}if(reconciled||!validSettings(saved)||saved.version<=version||JSON.stringify([...saved.work_formats].sort())!==JSON.stringify([...args.p_work_formats].sort())||!Object.entries(mapping).every(([key,prop])=>(saved[prop]??null)===(args['p_'+prop]??null))){let verified;try{verified=reconciled?saved:await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();}catch(e){requireCurrent();fields.dataset.uncertain='true';throw Error('Не удалось проверить сохранение основных полей. Обновите страницу перед повторной попыткой.');}const same=validSettings(verified)&&verified.version>version&&JSON.stringify([...verified.work_formats].sort())===JSON.stringify([...args.p_work_formats].sort())&&Object.entries(mapping).every(([key,prop])=>(verified[prop]??null)===(args['p_'+prop]??null));if(!same){fields.dataset.uncertain='true';throw Error('Не удалось подтвердить сохранение основных полей. Обновите страницу перед повторной попыткой.');}saved=verified;}fill(saved);}
  requireCurrent();status('Контакты сохранены. Доступны только вам.');
 }catch(e){if(!sectionCurrent())return;status(message(e));}
 finally{busy=false;fields.disabled=!sectionCurrent()||fields.dataset.uncertain==='true';form.removeAttribute('aria-busy');}
};
const retry=document.createElement('button');retry.type='button';retry.id='retry-contacts';retry.textContent='Повторить загрузку контактов';retry.hidden=true;document.getElementById('status').after(retry);let loading=false;async function initialize(){if(sectionInvalidated()||loading||ready)return;loading=true;retry.disabled=true;try{if(!id)id=await context('contacts');requireCurrent();const data=await rpc('get_my_specialist_settings',{p_specialist_id:id});requireCurrent();if(!validSettings(data))throw Error('Не удалось загрузить настройки. Повторите попытку.');fill(data);ready=true;fields.disabled=false;retry.hidden=true;status('Контакты: только вам. Пустые поля заполнять необязательно.');}catch(e){fields.disabled=true;if(sectionInvalidated())return;retry.hidden=false;status(message(e));}finally{loading=false;retry.disabled=sectionInvalidated();}}retry.onclick=initialize;await initialize();
