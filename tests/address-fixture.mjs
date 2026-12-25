// Test-only deterministic address suggestions. No external traffic or DaData secrets.
import assert from 'node:assert/strict';
const city={name:'Kaliningrad',fias_id:'test-city-fias',kind:'город'};
const street={address:'Test Street',city:city.name,streetId:'test-street-fias'};
const house={address:'Test Street, 12',city:city.name,houseId:'test-house-fias'};
export function addressFixture(body,allowedCompany){
 if(!body||body.company_id!==allowedCompany)return null;
 switch(body.mode){
  case 'branch-address-status':return {enabled:true,locality:null};
  case 'branch-city-search':return {rows:body.query==='Kaliningrad'?[city]:[]};
  case 'branch-address-search':
   if(body.city_id!==city.fias_id)return {rows:[]};
   return {rows:body.query==='Test Street'?[street]:body.query==='Test Street, 12'?[house]:[]};
  case 'sync-company-coordinates':return {checked:0};
  default:return null; // No other feature simulated as enabled.
 }
}
export async function fillConfirmedBranchAddress(page){
 const submit=page.locator('#branch-submit'), cityInput=page.locator('#new-city'), address=page.locator('#new-address');
 await page.getByText('Выберите населённый пункт.',{exact:true}).waitFor();
 await cityInput.fill('Kaliningrad');
 await page.getByRole('button',{name:'город Kaliningrad',exact:true}).click();
 await address.fill('Test Street');
 await page.getByRole('button',{name:'Test Street',exact:true}).click();
 await page.getByText('Теперь введите номер дома.',{exact:true}).waitFor();
 assert(await submit.isDisabled(),'Street without confirmed house must not save');
 await address.fill('Test Street, 999');
 await page.getByText('Точный дом не найден. Уточните адрес.',{exact:true}).waitFor();
 assert(await submit.isDisabled(),'Unknown house must not save');
 await address.fill('Test Street, 12');
 await page.getByRole('button',{name:house.address,exact:true}).waitFor();
 assert(await submit.isDisabled(),'Typed but unselected address must not save');
 await page.getByRole('button',{name:house.address,exact:true}).click();
 await page.getByText('Точный адрес выбран.',{exact:true}).waitFor();
 await page.locator('#branch-submit:not([disabled])').waitFor();
}
