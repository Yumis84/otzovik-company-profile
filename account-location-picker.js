export function bindLocality({input,list,status,search,onSelect,onInvalidate,initial=null,delay=180}){
 let ended=false,selected=initial, rows=[], active=-1, version=0, timer, composition=null, queuedQuery=null, postSelectionIme=null, pressedChoice=null, pressedTimer, pressPoint=null, deferredBlur=false;
 const same=(a,b)=>a.normalize('NFC').trim().toLowerCase().replace(/ё/g,'е')===b.normalize('NFC').trim().toLowerCase().replace(/ё/g,'е');
 const doc=input.ownerDocument;
 function close(invalidate=false){
  if(invalidate){version++;clearTimeout(timer);queuedQuery=null;}
  rows=[];active=-1;list.replaceChildren();list.hidden=true;
  input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
 }
 function releaseChoice(){
  clearTimeout(pressedTimer);pressedChoice=null;pressPoint=null;
  if(deferredBlur){deferredBlur=false;close(true);if(!selected)status.textContent='';}
 }
 function select(row){
  if(ended||!row)return;
  deferredBlur=false;releaseChoice();
  postSelectionIme=composition?{draft:input.value}:null;
  selected=row;
  input.value=selected.name;
  status.textContent='Выбран населённый пункт: '+selected.name;
  close(true);
  onSelect?.(selected);
 }
 function move(index){
  active=index;
  const options=list.querySelectorAll('[role=option]');
  for(let i=0;i<options.length;i++)options[i].setAttribute('aria-selected',String(i===index));
  const opt=options[index];
  if(opt){input.setAttribute('aria-activedescendant',opt.id);opt.scrollIntoView?.({block:'nearest'});}
 }
 function queue(value=input.value){
  if(ended||pressedChoice)return;
  const q=value.trim();
  if(selected&&same(q,selected.name))return;
  if(queuedQuery===q&&!selected)return;
  if(selected){selected=null;onInvalidate?.();}
  close(true);status.textContent='';
  queuedQuery=q;
  if(q.length<3)return;
  const request=version;
  timer=setTimeout(async()=>{
   try{
    status.textContent='Ищем населённый пункт…';
    const found=await search(q);
    if(ended||request!==version)return;
    rows=Array.isArray(found)?found.filter(x=>x&&x.fias_id&&x.name).slice(0,8):[];
    if(!rows.length){status.textContent='Не нашли населённый пункт. Попробуйте уточнить название или добавить регион.';return;}
    rows.forEach((row,i)=>{
     const item=doc.createElement('li');
     const action=doc.createElement('button');action.type='button';action.tabIndex=-1;item.setAttribute('role','presentation');item.append(action);
     action.id=list.id.replace(/-options$/,'')+'-option-'+i;
     action.setAttribute('role','option');action.setAttribute('aria-selected','false');
     action.textContent=[row.region,row.district,row.kind,row.name].filter(Boolean).join(' ');
     item.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();clearTimeout(pressedTimer);pressedChoice=row;pressPoint={x:e.clientX,y:e.clientY};
      version++;clearTimeout(timer);
      pressedTimer=setTimeout(releaseChoice,700);
     });
     item.addEventListener('pointercancel',releaseChoice);
     item.addEventListener('pointerup',e=>{
      if(e.pointerType!=='touch'||pressedChoice!==row||!pressPoint)return;
      if(Math.hypot(e.clientX-pressPoint.x,e.clientY-pressPoint.y)<12){e.preventDefault();select(row);}
      else releaseChoice();
     });
     item.addEventListener('click',()=>select(row));list.append(item);
    });
    input.setAttribute('aria-expanded','true');list.hidden=false;
    status.textContent='Выберите населённый пункт.';
   }catch{
    if(request===version)status.textContent='Подсказки недоступны. Попробуйте ещё раз.';
   }
  },delay);
 }
 input.addEventListener('input',e=>{
  if(postSelectionIme&&selected&&(/^(insertCompositionText|insertFromComposition|deleteCompositionText)$/.test(e.inputType??'')||(e.isComposing&&same(input.value,postSelectionIme.draft)))){
   input.value=selected.name;return;
  }
  if(!e.isComposing)postSelectionIme=null;
  queue();
 });
 input.addEventListener('compositionstart',()=>{
  postSelectionIme=null;
  const text=input.value,start=input.selectionStart??text.length,end=input.selectionEnd??start;
  composition={before:text.slice(0,start),after:text.slice(end)};
  if(selected){selected=null;onInvalidate?.();}close(true);
 });
 input.addEventListener('compositionupdate',e=>{
  if(postSelectionIme&&selected)return;
  if(composition&&e.data)queue(composition.before+e.data+composition.after);
 });
 input.addEventListener('compositionend',()=>{composition=null;if(postSelectionIme&&selected){input.value=selected.name;return;}queue();});
 input.addEventListener('blur',()=>{if(pressedChoice){deferredBlur=true;return;}composition=null;close(true);if(!selected)status.textContent='';});
 input.addEventListener('keydown',e=>{
  if(e.isComposing||composition)return;
  if(e.key==='Escape'){if(!list.hidden)e.preventDefault();close(true);return;}
  if(list.hidden||!rows.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();const step=e.key==='ArrowDown'?1:-1;
   move(active<0?(step===1?0:rows.length-1):(active+step+rows.length)%rows.length);
  }else if(e.key==='Enter'){e.preventDefault();if(active>=0)select(rows[active]);}
 });
 return {getId:()=>!ended&&selected&&same(input.value,selected.name)?selected.fias_id:null,destroy(){ended=true;selected=null;close(true)}};
}
export function mountCreateAddress({input,list,status,search,onChange=()=>{},nextInput,delay=350}){
 let city=null,choice=null,timer,rev=0,ended=false,dirty=false,left=false;
 const setStatus=(message,state='neutral')=>{status.textContent=message;status.dataset.locationState=state};
 const incomplete=(state='warning')=>setStatus('Адрес не выбран. Укажите номер дома или очистите поле.',state);
 const clear=()=>{clearTimeout(timer);++rev;choice=null;list.replaceChildren();list.hidden=true};
 const reset=(id,value='',focus=false)=>{clear();dirty=false;left=false;city=id||null;input.value=value;input.disabled=!city;setStatus(city?(value?'Адрес сохранён.':'Введите улицу и номер дома.'):'Сначала выберите населённый пункт.');if(city&&focus)input.focus()};
 input.addEventListener('focus',()=>{if(!ended)left=false});
 input.addEventListener('blur',()=>{if(ended)return;left=true;if(dirty&&input.value.trim()&&!choice&&status.dataset.locationState!=='error')incomplete()});
 input.addEventListener('input',()=>{
  if(ended)return;clear();dirty=true;left=false;onChange();const version=rev,locality=city,query=input.value.trim();
  if(!query){setStatus(city?'Введите улицу и номер дома.':'Сначала выберите населённый пункт.');return}
  if(!locality||query.length<3){setStatus('Введите не менее трёх символов.');return}
  setStatus('Ищем адрес…');
  timer=setTimeout(async()=>{try{const rows=await search(query,locality);if(ended||version!==rev||city!==locality)return;
   for(const row of rows){if(!row?.address||(!row.houseId&&!row.streetId))continue;const li=input.ownerDocument.createElement('li'),b=input.ownerDocument.createElement('button');b.type='button';b.textContent=row.address;b.addEventListener('click',()=>{if(ended||version!==rev||city!==locality)return;clear();input.value=row.address+(row.houseId?'':', ');if(row.houseId){choice={houseId:row.houseId,query,city:locality,address:row.address};setStatus('Точный адрес выбран.','success')}else{setStatus('Теперь введите номер дома.','warning');input.focus()}onChange();if(choice&&nextInput&&!nextInput.disabled&&!nextInput.readOnly&&!nextInput.hidden)nextInput.focus()});li.append(b);list.append(li)}
   list.hidden=!list.children.length;if(left){if(status.dataset.locationState!=='error')incomplete()}else if(status.dataset.locationState!=='error'){setStatus(list.hidden?'Уточните улицу и номер дома.':'Выберите улицу или дом.',list.hidden?'warning':'neutral')}
  }catch{if(!ended&&version===rev&&status.dataset.locationState!=='error')setStatus('Поиск адреса недоступен. Можно оставить поле пустым.','warning')}},delay);
 });
 input.addEventListener('keydown',e=>{if(ended)return;if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.focus()}if(e.key==='Escape')list.hidden=true});
 return {reset,selected:()=>!ended&&choice&&city===choice.city?{...choice}:null,hasText:()=>!!input.value.trim(),focusIncomplete(){if(!ended&&!choice&&input.value.trim()){incomplete('error');input.focus()}},destroy(){ended=true;clear();input.disabled=true}};
}
