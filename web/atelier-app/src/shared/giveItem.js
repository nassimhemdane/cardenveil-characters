import {withItemFromTemplate,withWeaponFromTemplate,findEquipmentTemplate} from '../vendor/characterSheet.js';

/** Use the Atelier constructors without equipping or recalculating the recipient. */
export function giveItem(sheet,payload){
 if(payload.isWeapon){
  const template=findEquipmentTemplate(payload.name);
  return withWeaponFromTemplate(sheet,payload.name,{...payload.draft,...(template?{typeArme:template.nom}:{}),equipped:false});
 }
 return withItemFromTemplate(sheet,payload.name,payload.quantity,payload.draft);
}
