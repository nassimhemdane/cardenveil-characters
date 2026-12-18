import {WEAPONS} from './rules.js';

export function initialInventory(weapons){
 return weapons.map((weaponId,slot)=>({id:weapons.filter(id=>id===weaponId).length>1?`weapon-${weaponId}-${slot}`:`weapon-${weaponId}`,kind:'weapon',weaponId,name:WEAPONS.find(w=>w.id===weaponId).name,slot,quantity:1})).concat({id:'healing-potion',kind:'potion',name:'Potion de soin',slot:2,quantity:1});
}
export function ensureInventory(actor){
 actor.inventory??=initialInventory(actor.weapons);
 actor.quickSlots??=Array.from({length:6},(_,i)=>actor.inventory[i]?.id||null);
 const potion=actor.inventory.find(item=>item.kind==='potion');if(potion)potion.quantity=actor.potion;
 return actor.inventory;
}
export function assignItem(actor,itemId,slot,quick=false){
 const items=ensureInventory(actor),item=items.find(v=>v.id===itemId);
 if(!item||!Number.isInteger(slot)||slot<0||slot>=(quick?6:12))throw Error('Emplacement ou objet invalide.');
 if(quick){actor.quickSlots[slot]=itemId;return;}
 const other=items.find(v=>v.slot===slot);if(other)other.slot=item.slot;item.slot=slot;
}
