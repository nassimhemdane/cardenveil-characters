import {EQUIPMENT_CATALOG,weaponTags,attackBonus} from '../vendor/characterSheet.js';
const key=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').trim();
export const declaredWeaponTypes=EQUIPMENT_CATALOG.filter(group=>group.kind==='arme').flatMap(group=>[
 {value:group.family,label:group.family,properties:[...new Set(group.items.flatMap(item=>weaponTags(item)))].filter(tag=>group.items.every(item=>weaponTags(item).includes(tag)))},
 ...group.items.map(item=>({value:item.nom,label:item.nom,properties:weaponTags(item)}))
]);
export function declaredWeaponProfile(weapon){
 const declared=weapon?.typeArme??weapon?.weaponType??weapon?.type??weapon?.family??weapon?.famille;
 const type=declaredWeaponTypes.find(item=>key(item.value)===key(declared)||key(item.value).replace(/s$/,'')===key(declared));
 return {type:type?.value||'',properties:type?.properties||[]};
}
export function attackWeapon(weapon,stats,miss){
 const profile=declaredWeaponProfile(weapon),rawDie=String(weapon?.de??'');
 const die=/^\d+$/.test(rawDie)?`1d${rawDie}`:rawDie.replace(/^d/,'1d');
 const stat=key(weapon?.caracteristique||'force');
 const modifier=Number.isFinite(stats?.[stat])?Math.floor((stats[stat]-10)/2):0;
 return {de:die,nom:profile.type,tags:profile.properties,proprietes:'',...(profile.type&&typeof weapon?.finesse==='boolean'?{finesse:weapon.finesse}:{}),bonus:weapon?.caracteristique?modifier+(Number(weapon?.bonusDegats??weapon?.bonus)||0):attackBonus(weapon,stats),seuilMiss:miss};
}
