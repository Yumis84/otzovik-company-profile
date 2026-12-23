const text=v=>typeof v==='string'?v.trim():'';
export function planProfileLocationUpdate(base,form){
 const city=text(form.city),address=text(form.address),cityChanged=city!==text(base.city),addressChanged=base.editableAddress&&address!==text(base.address),selected=form.selectedCity,house=form.selectedAddress;
 if(!cityChanged&&!addressChanged)return {kind:'legacy'};
 const cityId=cityChanged?(selected?.name===city?selected.fias_id:null):(selected?.name===city?selected.fias_id:base.cityId);
 if(!cityId||!city)return {kind:'invalid',message:'Выберите населённый пункт из подсказок.'};
 if(base.editableAddress&&(addressChanged||(cityChanged&&base.address))){
  if(!address||!house||house.city!==cityId||house.address!==address||!house.houseId||!house.query)return {kind:'invalid',message:'Выберите точный дом из подсказок. Старый адрес не будет удалён.'};
  return {kind:'verified',locality_fias_id:cityId,address_house_id:house.houseId,address_query:house.query,location_id:base.locationId||null};
 }
 return {kind:'verified',locality_fias_id:cityId};
}
const canonicalName=v=>text(v).normalize('NFC').toLocaleLowerCase('ru').replace(/ё/g,'е');
export function resolveKnownCity(rows,city){
 if(!Array.isArray(rows)||!canonicalName(city))return null;
 const matches=new Map();
 for(const r of rows)if(typeof r?.fias_id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(r.fias_id)&&canonicalName(r.name)===canonicalName(city))matches.set(r.fias_id.toLowerCase(),r);
 return matches.size===1?[...matches.values()][0]:null;
}
