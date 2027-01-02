import {installCompactNavigation,mountCabinetContextCard,clearCabinetContextCard} from './account-compact-navigation.js';
// Pure specialist UI helpers. No company context, RPC or storage.
export const isUUID=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||'');
export function navigation(node,id,active='profile',name=''){
 if(!node?.isConnected)return;
 const verified=isUUID(id);node.replaceChildren();
 const items=[['home','Мои профили','account-home.html'],...(verified||active==='profile'?[['profile','Профиль','account-create-specialist.html']]:[]),...(verified?[['services','Услуги','account-specialist-services.html'],['contacts','Контакты и работа','account-specialist-contacts.html'],['integrations','Сервисы','account-specialist-integrations.html']]:[])];
 for(const [key,label,file] of items){const a=document.createElement('a');a.textContent=label;a.href=key==='home'?file:verified?file+'?id='+encodeURIComponent(id):'#profile';if(key===active){a.className='active';a.setAttribute('aria-current','page');}node.append(a);}
 installCompactNavigation(node)?.close();
 const plaque=document.getElementById('specialist-context');
 if(plaque){
  if(verified){mountCabinetContextCard(plaque,{kind:'specialist',variant:'specialist',label:'Редактируется специалист',name,avatarText:[...String(name??'').trim()][0]?.toUpperCase()||'С',changeLabel:''});const change=plaque.querySelector('.specialist-context-change');if(change){change.hidden=true;change.style.display='none';}}
  else clearCabinetContextCard(plaque);
 }
}
export function text(tag,value,className=''){const el=document.createElement(tag);el.textContent=value??'';el.className=className;return el;}
/** Native validation with persistent accessible indication (specialist forms only). */
export function installValidation(form){
 form.noValidate=true;
 form.addEventListener('invalid',event=>event.target.setAttribute('aria-invalid','true'),true);
 form.addEventListener('input',event=>{const field=event.target;if(typeof field.setCustomValidity==='function'){field.setCustomValidity('');field.removeAttribute('aria-invalid');}});
}
export function fieldError(field,message){
 field.setCustomValidity(message);field.setAttribute('aria-invalid','true');
 field.focus();field.reportValidity();return false;
}
export function validateForm(form){
 for(const field of form.querySelectorAll('input,textarea,select')){
  if(field.disabled||!field.willValidate)continue;
  if(field.required&&['text','textarea'].includes(field.type)&&!field.value.trim())field.setCustomValidity('Заполните это поле.');
  if(field.checkValidity())field.removeAttribute('aria-invalid');
 }
 if(form.checkValidity())return true;
 const first=form.querySelector(':invalid:not(fieldset)');
 if(first){first.focus();first.reportValidity();}return false;
}
