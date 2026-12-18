import test from 'node:test';
import assert from 'node:assert/strict';
import {attackWeapon,declaredWeaponProfile} from '../src/shared/declaredWeapon.js';
import {runAttack} from '../src/vendor/attackRoll.js';
import {giveItem} from '../src/shared/giveItem.js';
import {EQUIPMENT_CATALOG,weaponFromTemplate,attackBonus} from '../src/vendor/characterSheet.js';

const stats={force:22,agilite:8,esprit:18,social:16};
async function attack(weapon){let i=0;const sequence=[12,2,4];return runAttack(attackWeapon(weapon,stats,2),stats,{decayAdvantage:false,maxCrits:100},(count)=>Array.from({length:count},()=>sequence[i++]));}
test('basic attack uses only a declared type, never its name or property text',async()=>{
 const weapon={nom:'Hache de légende',de:12,caracteristique:'force',bonusDegats:0,proprietes:['Hache'],tags:['hache']};
 assert.deepEqual(declaredWeaponProfile(weapon),{type:'',properties:[]});
 const neutral=await attack(weapon),typed=await attack({...weapon,typeArme:'Haches'});
 assert.equal(neutral.hache,false);assert.equal(neutral.total,20);
 assert.equal(typed.hache,true);assert.equal(typed.total,24);
 assert.equal(declaredWeaponProfile({...weapon,typeArme:'type inconnu'}).type,'');
});
test('Atelier weapon scaling and explicit zero bonuses survive translation',()=>{
 const weapon={...weaponFromTemplate(''),de:'1d8',scaling:'esprit',bonus:0};
 assert.equal(attackWeapon(weapon,stats,1).bonus,attackBonus(weapon,stats));
 assert.equal(attackWeapon({...weapon,caracteristique:'agilite',bonusDegats:0},stats,1).bonus,-1);
});
test('giving equipment preserves all source fields and leaves stats and equipment untouched',()=>{
 const source={stats,inventoryItems:[],weapons:[],extension:{zero:0,off:false,missing:null},equipment:{plastron:{armure:4}}};
 const snapshot=structuredClone(source);
 const item=giveItem(source,{name:'',isWeapon:false,quantity:3,draft:{name:'Potion test',type:'Consommable',quantite:3}});
 assert.deepEqual(source,snapshot);assert.equal(item.inventoryItems[0].quantite,3);
 assert.deepEqual(item.extension,snapshot.extension);assert.deepEqual(item.equipment,snapshot.equipment);
 const template=EQUIPMENT_CATALOG.find(group=>group.kind==='arme').items[0];
 const armed=giveItem(source,{name:template.nom,isWeapon:true,draft:{nom:'Arme offerte',equipped:true}});
 assert.equal(armed.weapons[0].typeArme,template.nom);assert.equal(armed.weapons[0].equipped,false);
 const blank=giveItem(source,{name:'',isWeapon:true,draft:{nom:'Arme inconnue',de:'1d8'}});
 assert.deepEqual(declaredWeaponProfile(blank.weapons[0]),{type:'',properties:[]});
});
