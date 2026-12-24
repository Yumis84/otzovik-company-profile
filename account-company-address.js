const str=v=>typeof v==='string'?v.trim():'';
export function partitionLocations(rows){
 if(!Array.isArray(rows)||rows.some(r=>!r||!str(r.id)||!str(r.status)||![null,'primary','branch'].includes(r.location_kind))||new Set(rows.map(r=>r.id)).size!==rows.length)return {valid:false,primary:null,branches:[],unresolved:[]};
 const primary=rows.filter(r=>r.location_kind==='primary');
 if(primary.length>1)return {valid:false,primary:null,branches:[],unresolved:[]};
 return {valid:true,primary:primary[0]||null,branches:rows.filter(r=>r.location_kind==='branch'),unresolved:rows.filter(r=>r.location_kind===null)};
}
export function addressState(rows){
 const view=partitionLocations(rows);
 if(!view.valid)return {kind:'unavailable',locations:[]};
 if(!view.primary)return {kind:view.unresolved.length?'unresolved':'empty',locations:[]};
 const p=view.primary;
 if(!str(p.address)||!str(p.city))return {kind:'unavailable',locations:[]};
 return {kind:p.status==='published'?'single':'inactive',locations:[p]};
}
export function normalizeSuggestions(rows,{cityId,city}={}){
 if(!Array.isArray(rows))return [];
 const seen=new Set(), out=[];
 for(const row of rows){
  const d=row?.data, address=str(row?.value), houseId=str(d?.house_fias_id), locality=str(d?.settlement)||str(d?.city);
  if(!address||address.length>500||!houseId||!str(d?.house)||!locality||d?.country_iso_code!=='RU')continue;
  if(cityId&&![d.city_fias_id,d.settlement_fias_id].includes(cityId))continue;
  if(!cityId&&city&&locality.toLocaleLowerCase('ru')!==city.trim().toLocaleLowerCase('ru'))continue;
  if(seen.has(houseId))continue;seen.add(houseId);out.push({address,city:locality,houseId});
 }
 return out.slice(0,8);
}
export function makeAddressPicker({search,scope}){
 let generation=0,active=true,rows=[],selection=null;
 return {
  async query(value){const current=++generation;selection=null;rows=[];if(!active||str(value).length<3)return [];
   try{const response=await search(str(value),scope);if(active&&current===generation&&Array.isArray(response))rows=response;return current===generation?rows.slice():[]}
   catch(e){if(active&&current===generation)throw e;return []}
  },
  results:()=>rows.slice(),selected:()=>selection,
  select(index){if(!active||!rows[index])return false;selection=rows[index];return true},
  invalidate(){active=false;++generation;rows=[];selection=null}
 };
}

const DRAFT_KEY='otzovik_address_draft_v1', MAX_AGE=5*60*1000;
const validScope=s=>['company','actor','session'].every(k=>str(s?.[k])&&s[k].length<=128);
const validAddress=a=>str(a?.address)&&a.address.length<=500&&str(a?.city)&&a.city.length<=120&&str(a?.houseId)&&a.houseId.length<=128;
const copyAddress=a=>({address:str(a.address),city:str(a.city),houseId:str(a.houseId)});
const validStreet=a=>str(a?.address)&&a.address.length<=500&&str(a?.city)&&a.city.length<=120&&str(a?.streetId)&&a.streetId.length<=128&&!str(a?.houseId);
const validSuggestion=a=>validAddress(a)||validStreet(a);
const copySuggestion=a=>validAddress(a)?copyAddress(a):({address:str(a.address),city:str(a.city),streetId:str(a.streetId)});
export function addressSessionScope(company,session){
 try{
  const actor=session?.user?.id, payload=session?.access_token?.split('.')[1];
  if(!actor||!payload)return null;
  const claims=JSON.parse(atob(payload.replace(/-/g,'+').replace(/_/g,'/')));
  const scope={company,actor,session:claims.session_id};
  return claims.sub===actor&&validScope(scope)?scope:null;
 }catch{return null}
}
export function makeAddressDraft(storage,scope,address,now=Date.now()){
 if(!validScope(scope)||!validAddress(address)||!Number.isFinite(now))throw Error('invalid_address_draft');
 storage.setItem(DRAFT_KEY,JSON.stringify({scope:{company:scope.company,actor:scope.actor,session:scope.session},address:copyAddress(address),at:now}));
}
export function takeAddressDraft(storage,scope,now=Date.now()){
 try{
  const raw=storage.getItem(DRAFT_KEY);storage.removeItem(DRAFT_KEY);
  if(!raw||!validScope(scope))return null;
  const d=JSON.parse(raw);
  if(!validScope(d.scope)||!validAddress(d.address)||!Number.isFinite(d.at)||!Number.isFinite(now)||now<d.at||now-d.at>MAX_AGE)return null;
  if(['company','actor','session'].some(k=>scope[k]!==d.scope[k]))return null;
  return copyAddress(d.address);
 }catch{return null}
}
export function clearAddressDraft(storage){try{storage.removeItem(DRAFT_KEY)}catch{}}

// The caller supplies an authenticated, authorized address-search transport.
// No implicit or guessed endpoint is called. No database writes occur here.
export function mountAddressInput(root,{search,scope,onContinue,delay=450}={}){
 root.replaceChildren();
 const doc=root.ownerDocument;
 const make=(tag,label)=>{const node=doc.createElement(tag);if(label)node.textContent=label;return node};
 const status=make('p');status.setAttribute('role','status');
 if(typeof search!=='function'||typeof onContinue!=='function'||!validScope(scope)){
  status.textContent='Поиск адреса пока недоступен.';root.append(status);return {destroy(){root.replaceChildren()}};
 }
 const label=make('label','Улица и номер дома');const input=make('input');
 input.type='search';input.autocomplete='off';input.placeholder='Например, Красная 12';input.maxLength=180;label.append(input);
 const list=make('ul');list.hidden=true;list.setAttribute('aria-label','Варианты адреса');
 const next=make('button','Продолжить в филиалах');next.type='button';next.dataset.continue='';next.disabled=true;
 status.textContent='Начните с улицы, затем укажите номер дома.';root.append(label,list,status,next);
 const picker=makeAddressPicker({search:async(q,s)=>(await search(q,s)).filter(validSuggestion),scope});let timer,revision=0,ended=false,busy=false,chosen=null;
 const render=values=>{
  list.replaceChildren();list.hidden=!values.length;
  values.forEach((value,i)=>{const li=make('li'),b=make('button',value.address);b.type='button';b.dataset.option=String(i);
   b.addEventListener('click',()=>{if(ended||busy||!picker.select(i))return;const selected=picker.selected();
    if(validStreet(selected)){chosen=null;input.value=selected.address+', ';list.hidden=true;status.textContent='Теперь введите номер дома.';next.disabled=true;input.focus();return}
    if(!validAddress(selected))return;chosen=copyAddress(selected);input.value=chosen.address;list.hidden=true;status.textContent='Выбран адрес: '+chosen.city;next.disabled=false});li.append(b);list.append(li)});
 };
 input.addEventListener('input',()=>{
  clearTimeout(timer);const version=++revision;chosen=null;next.disabled=true;render([]);
  const q=input.value.trim();status.textContent=q.length<3?'Введите не менее трёх символов.':'Ищем адрес…';
  // Invalidate pending search now, not only after debounce.
  picker.query('').catch(()=>{});
  if(q.length<3)return;
  timer=setTimeout(async()=>{try{const rows=await picker.query(q);if(ended||version!==revision)return;render(rows.filter(validSuggestion));status.textContent=rows.length?'Выберите улицу или точный дом.':/\d/.test(q)?'Точный дом не найден. Уточните адрес или введите вручную.':'Добавьте номер дома, чтобы найти полный адрес.'}catch{if(!ended&&version===revision){render([]);status.textContent='Поиск адреса недоступен. Попробуйте позже.'}}},delay);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){list.hidden=true;return}if(e.key==='ArrowDown'&&!list.hidden){e.preventDefault();list.querySelector('button')?.focus()}if(e.key==='Enter'){e.preventDefault();if(!list.hidden)list.querySelector('button')?.focus()}});
 list.addEventListener('keydown',e=>{if(e.key==='Escape'){list.hidden=true;input.focus()}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const controls=[...list.querySelectorAll('button')],i=controls.indexOf(e.target),j=i+(e.key==='ArrowDown'?1:-1);if(controls[j])controls[j].focus();else input.focus()}});
 next.addEventListener('click',async()=>{if(ended||busy||!chosen||!validAddress(chosen))return;busy=true;next.disabled=true;input.disabled=true;try{await onContinue(copyAddress(chosen));}catch{if(!ended){status.textContent='Не удалось открыть форму филиала. Повторите попытку.';busy=false;input.disabled=false;next.disabled=false}}});
 return {destroy(){ended=true;++revision;clearTimeout(timer);picker.invalidate();chosen=null;root.replaceChildren()}};
}

// No new public endpoint or key: use the existing locality function. Enable
// the picker only when that exact server confirms access for this company.
export async function getAddressSearchTransport({invoke,scope,isCurrent}={}){
 if(typeof invoke!=='function'||typeof isCurrent!=='function'||!validScope(scope)||!isCurrent())return null;
 const matches=s=>validScope(s)&&['company','actor','session'].every(k=>s[k]===scope[k]);
 try{
  const result=await invoke('company-locality-pilot',{body:{mode:'address-status',company_id:scope.company}});
  if(result?.error||result?.data?.enabled!==true||!isCurrent())return null;
 }catch{return null}
 return async (query,s)=>{
  if(!matches(s)||!isCurrent())throw Error('address_scope_changed');
  const response=await invoke('company-locality-pilot',{body:{mode:'address-search',company_id:scope.company,query}});
  if(!isCurrent()||response?.error||!Array.isArray(response?.data?.rows))throw Error('address_search_unavailable');
  return response.data.rows.filter(validSuggestion).slice(0,8).map(copySuggestion);
 };
}

// Branches may use the company's current locality or an explicitly selected
// different locality. The server independently resolves its FIAS ID.
export async function getBranchAddressTransport({invoke,scope,isCurrent}={}){
 if(typeof invoke!=='function'||!validScope(scope)||typeof isCurrent!=='function'||!isCurrent())return null;
 const call=async(mode,extra={})=>{
  if(!isCurrent())throw Error('address_scope_changed');
  const r=await invoke('company-locality-pilot',{body:{mode,company_id:scope.company,...extra}});
  if(!isCurrent()||r?.error)throw Error('address_search_unavailable');
  return r.data;
 };
 try{
  const status=await call('branch-address-status');
  if(status?.enabled!==true)return null;
  return {locality:str(status.locality?.name)?{name:str(status.locality.name),fias_id:null}:null,
   searchCity:async query=>(await call('branch-city-search',{query})).rows,
   searchAddress:async(query,city)=>((await call('branch-address-search',{query,city_id:city.fias_id??null})).rows??[]).filter(validSuggestion).slice(0,8).map(copySuggestion)};
 }catch{return null}
}
const validLocality=a=>str(a?.name)&&a.name.length<=120&&str(a?.fias_id)&&a.fias_id.length<=128;
export function mountBranchAddress({cityInput,addressInput,cityRoot,addressRoot,manualButton,transport,scope,isCurrent,onChange=()=>{},initialDraft=null,delay=450}){
 if(!transport||!validScope(scope)||!isCurrent())return null;
 const doc=cityInput.ownerDocument;
 let dead=false,manual=false,city=transport.locality,chosen=null,ct,at,cr=0,ar=0;
 const make=(tag,label)=>{const e=doc.createElement(tag);if(label)e.textContent=label;return e};
 const cityStatus=make('p'),addressStatus=make('p'),cl=make('ul'),al=make('ul');
 for(const status of [cityStatus,addressStatus])status.setAttribute('role','status');
 const setAddressStatus=(message,state='neutral')=>{addressStatus.textContent=message;addressStatus.dataset.locationState=state};
 for(const list of [cl,al])list.hidden=true;
 cl.setAttribute('aria-label','Варианты города');al.setAttribute('aria-label','Варианты адреса');
 cityRoot.replaceChildren(cl,cityStatus);addressRoot.replaceChildren(al,addressStatus);
 cityRoot.hidden=addressRoot.hidden=false;manualButton.hidden=true;
 const active=()=>!dead&&isCurrent();
 const clear=(list)=>{list.replaceChildren();list.hidden=true};
 const resetAddress=()=>{clearTimeout(at);++ar;chosen=null;addressInput.value='';clear(al);addressInput.disabled=!city&&!manual;setAddressStatus(city?'Введите улицу и номер дома.':'Сначала выберите город.')};
 const changed=()=>onChange();
 const invalidateCity=()=>{clearTimeout(ct);++cr;clear(cl)};
 const setCity=row=>{invalidateCity();city={name:str(row.name),fias_id:row.fias_id??null};cityInput.value=city.name;cityStatus.textContent='Выбран город: '+city.name;resetAddress();changed();addressInput.focus()};
 const rowButton=(root,label,select)=>{const li=make('li'),b=make('button',label);b.type='button';b.addEventListener('click',()=>{if(active()&&!manual)select()});li.append(b);root.append(li);root.hidden=false};
 const suggestCity=()=>{
  if(!active())return;if(manual){addressInput.value='';changed();return}
  invalidateCity();city=null;resetAddress();changed();
  const q=cityInput.value.trim(),n=cr;
  cityStatus.textContent=q.length<3?'Введите не менее трёх символов.':'Ищем населённый пункт…';
  if(q.length<3)return;
  ct=setTimeout(async()=>{try{const rows=await transport.searchCity(q);if(!active()||manual||n!==cr)return;for(const row of (Array.isArray(rows)?rows:[]).filter(validLocality).slice(0,8))rowButton(cl,[row.region,row.district,row.kind,row.name].filter(Boolean).join(' '),()=>setCity(row));cityStatus.textContent=cl.hidden?'Город не найден. Уточните название.':'Выберите населённый пункт.'}catch{if(active()&&n===cr)cityStatus.textContent='Поиск города недоступен. Попробуйте позже.'}},delay);
 };
 const suggestAddress=()=>{
  if(!active()||manual)return;
  clearTimeout(at);const n=++ar;chosen=null;clear(al);changed();
  if(!city){setAddressStatus('Сначала выберите город.');return}
  const q=addressInput.value.trim(), selectedCity=city;
  setAddressStatus(q.length<3?'Введите не менее трёх символов.':'Ищем адрес…');if(q.length<3)return;
  at=setTimeout(async()=>{try{const rows=await transport.searchAddress(q,selectedCity);if(!active()||manual||n!==ar||city!==selectedCity)return;
   for(const row of (Array.isArray(rows)?rows:[]).filter(validSuggestion).slice(0,8))rowButton(al,row.address,()=>{
    clear(al);if(validStreet(row)){addressInput.value=row.address+', ';chosen=null;setAddressStatus('Теперь введите номер дома.','warning');addressInput.focus()}else{chosen=copyAddress(row);addressInput.value=chosen.address;setAddressStatus('Точный адрес выбран.','success')}changed();
   });setAddressStatus(al.hidden?(/\d/.test(q)?'Точный дом не найден. Уточните адрес.':'Добавьте номер дома.'):'Выберите улицу или точный дом.',al.hidden?'warning':'neutral');
  }catch{if(active()&&n===ar)setAddressStatus('Поиск адреса недоступен. Попробуйте позже.','warning')}},delay);
 };
 const switchManual=()=>{if(!active())return;manual=!manual;invalidateCity();clearTimeout(at);++ar;clear(al);chosen=null;manualButton.textContent=manual?'Использовать подсказки DaData':'Ввести адрес вручную';cityStatus.textContent=manual?'Ручной ввод города.':'Выберите населённый пункт.';setAddressStatus(manual?'Ручной ввод адреса.':'Выберите точный дом.');addressInput.disabled=false;if(!manual){city=null;addressInput.value='';addressInput.disabled=true;suggestCity()}changed()};
 cityInput.addEventListener('input',suggestCity);addressInput.addEventListener('input',suggestAddress);manualButton.addEventListener('click',switchManual);
 const keyboard=(input,list)=>e=>{if(e.key==='Escape'){clear(list)}if((e.key==='ArrowDown'||e.key==='Enter')&&!list.hidden){e.preventDefault();list.querySelector('button')?.focus()}else if(e.key==='Enter'&&!manual)e.preventDefault()};
 const ck=keyboard(cityInput,cl),ak=keyboard(addressInput,al);cityInput.addEventListener('keydown',ck);addressInput.addEventListener('keydown',ak);
 const reset=()=>{
  invalidateCity();clearTimeout(at);++ar;clear(al);manual=false;city=transport.locality;chosen=null;
  manualButton.textContent='Ввести адрес вручную';
  cityInput.value=city?.name??'';addressInput.value='';addressInput.disabled=!city;cityStatus.textContent=city?'':'Выберите населённый пункт.';setAddressStatus(city?'Введите улицу и номер дома.':'Сначала выберите город.');changed();
 };
 reset();
 if(initialDraft&&city&&validAddress(initialDraft)&&initialDraft.city===city.name){chosen=copyAddress(initialDraft);addressInput.value=chosen.address;setAddressStatus('Адрес перенесён из профиля.','success');changed()}
 return {canSave:()=>active()&&(manual?!!str(cityInput.value)&&!!str(addressInput.value):!!city&&!!chosen&&cityInput.value===city.name&&addressInput.value===chosen.address),
   reset,destroy(){dead=true;invalidateCity();clearTimeout(at);++ar;clear(al);cityInput.removeEventListener('input',suggestCity);addressInput.removeEventListener('input',suggestAddress);manualButton.removeEventListener('click',switchManual);cityInput.removeEventListener('keydown',ck);addressInput.removeEventListener('keydown',ak);cityRoot.hidden=addressRoot.hidden=manualButton.hidden=true;chosen=null;addressInput.value='';changed()}};
}

/* Coordinates are synced after a verified address is saved, or once for older saved addresses.
   The server owns the address, access check, claim and cache; public pages never invoke this. */
export async function syncCompanyCoordinates({invoke,companyId,isCurrent=()=>true}={}){
 if(typeof invoke!=='function'||typeof companyId!=='string'||!isCurrent())return false;
 try{
  for(let i=0;i<3&&isCurrent();i++){
   const result=await invoke('company-locality-pilot',{body:{mode:'sync-company-coordinates',company_id:companyId}});
   if(!isCurrent()||result?.error)return false;
   if(result?.data?.deferred||result?.data?.checked<5||typeof result?.data?.checked!=='number')return true;
  }
  return isCurrent();
 }catch{return false}
}
