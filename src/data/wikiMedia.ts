import catalog from './wiki-media.json';

export type WikiVehicle = {label:string;page:string;image:string|null;variants:Record<string,string>};
export type WikiStation = {name:string;image:string;page:string};
const vehicles = catalog.vehicles as Record<string,WikiVehicle>;
const aliases:Record<string,string>={'4e':'eu07','102e':'ep08','71e':'cd163','cd163':'cd163','201e':'et22','dragon2':'dragon','e6acta':'dragon','traxx':'traxx','e186':'traxx','br285':'br285','pendolino':'pendolino','en57':'kibel','en71':'kibel','kibel':'kibel','elf':'elf','impuls':'impuls','36wed':'impuls','ty2':'ty2'};
const key=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const variant=(s:string)=>s.split('/').pop()!.split(':')[0].replace(/\s+variant\s*$/i,'').trim();
export function vehicleInfo(items:string[]) {
  for(const value of items){
    const label=variant(value),id=key(label);
    const exact=Object.values(vehicles).find(v=>v.variants[id]);
    // EP08 can be reported under the API's 4E group. Prefer the visible vehicle designation.
    const byDesignation=/^ep08/i.test(label)?'ep08':/^en71/i.test(label)?'kibel':undefined;
    const family=exact??vehicles[byDesignation??aliases[value.split('/')[0].toLowerCase()]];
    if(family)return {label,family:family.label,image:exact?.variants[id]??family.image,fallbackImage:family.image,page:family.page,exact:!!exact,known:true};
  }
  return {label:items[0]?variant(items[0]):'Vozidlo nerozpoznáno',family:'Železniční vozidlo',image:null,fallbackImage:null,page:null,exact:false,known:false};
}
export const stationKey=(s:string)=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
export function stationMedia(name:string):WikiStation|null {
  return (catalog.stations as Record<string,WikiStation>)[stationKey(name)]??null;
}
export const heroMedia=catalog.hero;

/** Timetable locoType describes a family, not a particular unit. Only use bundled representative images. */
export function timetableVehicleImage(value:string):string|null {
 const label=value.trim().toUpperCase();
 const rules:readonly [RegExp,string][]=[
  [/^(?:EP08|102E)\b/,'ep08'],[/^(?:EU07|EP07|4E)\b/,'eu07'],[/^(?:ET22|201E)\b/,'et22'],
  [/^(?:ET25|E6ACT[A-Z]*|DRAGON(?:\s*2)?)\b/,'dragon'],[/^(?:EU43|E186|TRAXX)\b/,'traxx'],
  [/^(?:ED250|PENDOLINO)\b/,'pendolino'],[/^(?:EN57|EN71)\b/,'kibel'],[/^(?:EN76|EN96|ELF)\b/,'elf'],
  [/^(?:36WED|IMPULS\s*2)\b/,'impuls'],[/^(?:BR285)\b/,'br285'],[/^(?:CD\s*163|\u010cD\s*163|163|71E)\b/,'cd163'],[/^TY2\b/,'ty2'],
 ];
 const family=rules.find(([re])=>re.test(label))?.[1],image=family?vehicles[family]?.image:null;
 return image?.startsWith('./assets/wiki/vehicles/')?image:null;
}
