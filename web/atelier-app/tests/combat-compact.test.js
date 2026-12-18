import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombat,dispatch,aiCommand,reactionOptions,knowledgeFor,exportSave,importSave,finalCost,cardPayment,has} from '../src/combat/engine.js';
import {ability,SENTINEL_ABILITIES,BASIC_REACTIONS} from '../src/combat/rules.js';

const run=(s,command)=>{const r=dispatch(s,command);assert.equal(r.error,null,JSON.stringify(command)+': '+r.error);return r.state;};
const fixture=()=>{const s=createCombat('compact',{secondEnemy:true,primary:'focus',secondary:'dagger'});s.phase='Joueurs';s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:2,y:0};s.actors.sentinelle.pos={x:3,y:2};for(const id of ['paragraphe','sentinelle'])s.actors[id].resources.reaction=0;return s;};

test('one blind opponent does not hide Camille from the other opponent',()=>{
 let s=fixture();s.actors.paragraphe.conditions=[{id:'blind',source:'camille',expires:3}];s=run(s,{type:'GOD_MODE',enabled:true});s=run(s,{type:'TOTEM'});assert.equal(has(s.actors.camille,'hidden'),false);assert.ok(dispatch(s,{type:'CAST',id:'hide'}).error);
 s=fixture();for(const id of ['paragraphe','sentinelle'])s.actors[id].conditions=[{id:'blind',source:'camille',expires:3}];s=run(s,{type:'GOD_MODE',enabled:true});s=run(s,{type:'TOTEM'});assert.equal(has(s.actors.camille,'hidden'),true);
});

test('concentration can track either target and clears effects on both',()=>{
 let s=fixture();s.activeNPC='sentinelle';s.actors.paragraphe.conditions=[{id:'marked',source:'camille',expires:3}];s=run(s,{type:'CONCENTRATION',id:'omen'});assert.equal(s.actors.camille.concentration,'omen');
 s.actors.sentinelle.conditions=[{id:'marked',source:'camille',expires:3},{id:'blind',source:'camille',expires:3}];s=run(s,{type:'CONCENTRATION',id:null});assert.equal(has(s.actors.paragraphe,'marked'),false);assert.equal(s.actors.sentinelle.conditions.length,0);
});

test('second opponent has its own stats, turn, attacks and token on the table',()=>{
 let s=createCombat('two',{secondEnemy:true});assert.equal(Object.keys(s.actors).length,3);assert.equal(s.actors.sentinelle.maxHp,90);assert.equal(s.activeNPC,'paragraphe');
 s=run(s,{type:'END_NPC'});assert.equal(s.activeNPC,'sentinelle');assert.equal(s.phase,'MJ');const cmd=aiCommand(s);assert.ok(['NPC_ATTACK','NPC_MOVE'].includes(cmd.type));
 s=run(s,{type:'END_NPC'});assert.equal(s.phase,'Joueurs');assert.equal(s.actors.camille.turnStart,1);
});
test('Sentinelle attacks use Sentinelle resources and actor as reaction source',()=>{
 let s=fixture();s.phase='MJ';s.activeNPC='sentinelle';s.actors.sentinelle.pos={x:1,y:0};const p=structuredClone(s.actors.paragraphe.resources);
 s=run(s,{type:'NPC_ATTACK',id:'sentinelStrike'});assert.equal(s.pending.actor,'sentinelle');assert.equal(s.actors.sentinelle.resources.action,0);assert.deepEqual(s.actors.paragraphe.resources,p);
 s.testDice=Array(40).fill(2);s=run(s,{type:'REACT',id:'parry'});assert.ok(s.actors.camille.received>0);assert.ok(s.events.some(e=>e.type==='damage'&&e.detail.source==='sentinelle'));
});
test('defeating Paragraphe does not win while the Sentinelle survives',()=>{
 let s=fixture();s.actors.paragraphe.hp=1;s.actors.sentinelle.hp=1;s.actors.camille.resources.action=2;s.testDice=Array(50).fill(2);
 s=run(s,{type:'CAST',id:'attack',target:'paragraphe'});assert.equal(s.actors.paragraphe.hp,0);assert.equal(s.result,null);assert.equal(s.actors.sentinelle.hp,1);
 s=run(s,{type:'CAST',id:'attack',target:'sentinelle'});assert.equal(s.actors.sentinelle.hp,0);assert.equal(s.result,'victory');
});
test('Analyse and Death Omen reveal only the selected opponent',()=>{
 let s=fixture();s.testDice=[20];s=run(s,{type:'CAST',id:'analysis',target:'sentinelle'});assert.equal(knowledgeFor(s,'sentinelle'),3);assert.equal(knowledgeFor(s,'paragraphe'),0);
 s=fixture();s=run(s,{type:'GOD_MODE',enabled:true});s=run(s,{type:'CAST',id:'omen',target:'sentinelle'});assert.ok(has(s.actors.sentinelle,'marked'));assert.equal(has(s.actors.paragraphe,'marked'),false);assert.equal(knowledgeFor(s,'paragraphe'),0);
});
test('fear of Paragraphe does not forbid attacks on Sentinelle',()=>{
 const s=fixture();s.actors.camille.conditions=[{id:'fear',source:'paragraphe',expires:3}];assert.ok(dispatch(s,{type:'CAST',id:'attack',target:'paragraphe'}).error);assert.equal(dispatch(s,{type:'CAST',id:'attack',target:'sentinelle'}).error,null);
});
test('God Mode removes only card cost, preserving resources and cards',()=>{
 let s=fixture();s=run(s,{type:'GOD_MODE',enabled:true});const def=ability('talons');assert.equal(finalCost(s,s.actors.camille,def),0);assert.equal(cardPayment(s,s.actors.camille,def,[]).cost,0);
 s=run(s,{type:'CAST',id:'talons',cards:[]});assert.equal(s.actors.camille.resources.bonus,0);assert.equal(s.discard.length,0);assert.equal(s.actors.camille.hand.length,0);assert.ok(s.actors.camille.talonsUntil>s.round);assert.ok(dispatch(s,{type:'CAST',id:'blackout'}).error);
 s=run(s,{type:'GOD_MODE',enabled:false});s.actors.camille.resources.bonus=1;assert.ok(dispatch(s,{type:'CAST',id:'talons'}).error);
});
test('God Mode allows totem without an anchor card and cleans it when disabled',()=>{
 let s=fixture();s=run(s,{type:'GOD_MODE',enabled:true});s=run(s,{type:'TOTEM'});assert.ok(s.actors.camille.crow);assert.equal(s.actors.camille.crowCard,null);s=importSave(exportSave(s));assert.ok(s.actors.camille.crow);s=run(s,{type:'GOD_MODE',enabled:false});assert.equal(s.actors.camille.crow,false);
});
test('Finir restores Camille and stops AI without claiming a victory',()=>{
 let s=fixture();const c=s.actors.camille;c.hp=12;c.conditions=[{id:'fear',source:'sentinelle',expires:3}];c.concentration='blackout';c.blackout=true;c.channel={value:16};c.fatigue=3;c.debt={action:1};c.talonsUntil=10;c.echoes=[{id:'echo-test',pos:{x:1,y:1},expires:5}];s.pending={kind:'move',actor:'sentinelle',ability:'sentinelStrike',point:{x:4,y:2}};
 s=run(s,{type:'FINISH'});assert.equal(s.result,'finished');assert.equal(s.actors.camille.hp,120);assert.deepEqual(s.actors.camille.conditions,[]);assert.equal(s.actors.camille.blackout,false);assert.equal(s.actors.camille.fatigue,0);assert.equal(s.pending,null);assert.equal(aiCommand(s),null);assert.equal(importSave(exportSave(s)).result,'finished');
 s=run(s,{type:'RESET'});assert.equal(s.result,null);assert.equal(Object.keys(s.actors).length,3);assert.equal(s.actors.sentinelle.hp,90);
});
test('inventory reordering and hotbar assignment cost no combat resources or RNG',()=>{
 let s=fixture(),before=s.rng,resources=structuredClone(s.actors.camille.resources);
 s=run(s,{type:'INVENTORY_MOVE',itemId:'healing-potion',slot:7});assert.equal(s.actors.camille.inventory.find(v=>v.id==='healing-potion').slot,7);
 s=run(s,{type:'ITEM_ASSIGN',itemId:'weapon-dagger',slot:5});assert.equal(s.actors.camille.quickSlots[5],'weapon-dagger');assert.deepEqual(s.actors.camille.resources,resources);assert.equal(s.rng,before);s=importSave(exportSave(s));assert.equal(s.actors.camille.quickSlots[5],'weapon-dagger');
 assert.ok(dispatch(s,{type:'ITEM_ASSIGN',itemId:'unknown',slot:0}).error);
});
test('equipping and consuming an item use existing Bonus Action rules',()=>{
 let s=fixture();s=run(s,{type:'EQUIP',itemId:'weapon-dagger'});assert.equal(s.actors.camille.activeWeapon,1);assert.equal(s.actors.camille.resources.bonus,0);
 s=fixture();s.actors.camille.hp=50;s=run(s,{type:'CAST',id:'potion'});assert.equal(s.actors.camille.hp,80);assert.equal(s.actors.camille.inventory.find(v=>v.kind==='potion').quantity,0);
});
test('two identical weapons still make a valid inventory and save',()=>{
 const s=createCombat('duplicate',{primary:'dagger',secondary:'dagger',secondEnemy:true});assert.equal(s.actors.camille.inventory.length,3);assert.equal(s.actors.camille.quickSlots.length,6);assert.doesNotThrow(()=>importSave(exportSave(s)));
});
test('base reactions and sentinel abilities resolve to real definitions',()=>{
 for(const a of [...SENTINEL_ABILITIES,...BASIC_REACTIONS])assert.equal(ability(a.id).id,a.id);assert.ok(BASIC_REACTIONS.some(v=>v.reactionId==='parry'));assert.ok(BASIC_REACTIONS.some(v=>v.reactionId==='precipitate'));
});
