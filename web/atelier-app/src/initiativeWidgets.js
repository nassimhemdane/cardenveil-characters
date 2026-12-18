import InlineDice from './shared/InlineDice.svelte';
import {resolveImpact} from './combat/impact.js';
import {createCombatAudio} from './combat/audio.js';
let combatAudio;
import {mount,unmount,tick} from 'svelte';
import AttackControls from './shared/AttackControls.svelte';
import StatTiles from './shared/StatTiles.svelte';
import RollResultView from './shared/RollResultView.svelte';
import ActionDiamonds from './vendor/ActionDiamonds.svelte';
import {runAttack} from './vendor/attackRoll.js';
import {attackWeapon,declaredWeaponProfile,declaredWeaponTypes} from './shared/declaredWeapon.js';
import {roll3D} from './diceService.js';
import DiceOverlay from './DiceOverlay.svelte';
import WidgetHost from './shared/WidgetHost.svelte';
import CardPicker from './shared/CardPicker.svelte';
import ItemAddPopup from './vendor/ItemAddPopup.svelte';
import {EQUIPMENT_CATALOG,fetchCharacterSheet,computeDerived} from './vendor/characterSheet.js';
import {giveItem} from './shared/giveItem.js';
const components={attack:AttackControls,stats:StatTiles,result:RollResultView,resources:ActionDiamonds,cards:CardPicker,item:ItemAddPopup,inlineDice:InlineDice};
window.CardenveilAtelier={
 impact:resolveImpact,combatStats:computeDerived,
 async sound(family,volume=.35){combatAudio??=createCombatAudio();combatAudio.configure({profile:'subtle',master:volume,effects:1,ui:.25,ambience:0,mute:false});if(await combatAudio.unlock())combatAudio.play({kind:'impact',family});},
 async localCharacter(){return (await fetchCharacterSheet())?.data??null;},
 giveItem,
 mount(target,kind,props){const component=mount(WidgetHost,{target,props:{component:components[kind],model:props}});return{update:component.update,destroy:()=>unmount(component)};},
 async attack(weapon,stats,miss,options={}){
  const result=await runAttack(attackWeapon(weapon,stats,miss),stats,{...options,maxCrits:100,decayAdvantage:options.decayAdvantage??false},(count,sides)=>Array.from({length:count},()=>Math.floor((options.random||Math.random)()*sides)+1));
  if(!result)throw new Error("Dé d'arme non renseigné.");return result;
 },
 attackWeapon,
 weapons:EQUIPMENT_CATALOG.filter(group=>group.kind==='arme').flatMap(group=>
   group.items.filter(item=>item.de).map(item=>({...item,typeArme:item.nom,family:group.family}))),
 weaponProfile:declaredWeaponProfile,weaponTypes:declaredWeaponTypes,
 async animate(data){if(!document.getElementById('cardenveil-shared-dice')){const target=document.createElement('div');target.id='cardenveil-shared-dice';document.body.append(target);mount(DiceOverlay,{target});await tick();}return roll3D(data);}
};
window.dispatchEvent(new Event('cardenveil-atelier-ready'));
