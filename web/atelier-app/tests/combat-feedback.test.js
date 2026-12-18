import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombat,dispatch,aiCommand,reactionOptions,inspectIntent,exportSave,importSave,tableFor,has} from '../src/combat/engine.js';
import {MAP} from '../src/combat/rules.js';

const run=(s,command)=>{const result=dispatch(s,command);assert.equal(result.error,null,JSON.stringify(command)+': '+result.error);return result.state;};
const ready=()=>{const s=createCombat('feedback');s.phase='Joueurs';s.actors.camille.pos={x:-5,y:0};s.actors.paragraphe.pos={x:-2.5,y:0};s.actors.paragraphe.resources.reaction=0;return s;};
const fear=s=>s.actors.camille.conditions.push({id:'fear',source:'paragraphe',expires:2});
const card=s=>{s.actors.camille.hand.push({id:'royal',value:'A',numericValue:13,suit:'♠',isRed:false});return 'royal';};

test('opening draw is free up to hand capacity and AI waits for explicit BEGIN',()=>{
 let s=createCombat('opening',{openingDraw:true}),tokens=structuredClone(s.actors.camille.tokens);
 assert.equal(s.actors.camille.hand.length,0);assert.equal(aiCommand(s),null);
 for(let i=0;i<3;i++)s=run(s,{type:'DRAW'});
 assert.equal(s.actors.camille.hand.length,3);assert.deepEqual(s.actors.camille.tokens,tokens);
 assert.ok(dispatch(s,{type:'DRAW'}).error);assert.ok(dispatch(s,{type:'CAST',id:'dodge'}).error);
 assert.ok(importSave(exportSave(s)).preparing);s=run(s,{type:'BEGIN'});assert.equal(s.preparing,false);assert.ok(aiCommand(s));
});
test('no Reaction means no intervention options even with Action and Bonus remaining',()=>{
 const s=ready();s.phase='MJ';s.actors.camille.resources.reaction=0;s.pending={kind:'move',actor:'paragraphe',ability:'jab',point:{x:1,y:0}};
 assert.deepEqual(reactionOptions(s).map(v=>v.id),['pass']);assert.ok(dispatch(s,{type:'REACT',id:'intervene'}).error);
});
test('NPC attack resolves without opening a Reaction window when Reaction is exhausted',()=>{
 let s=ready();s.phase='MJ';s.actors.camille.resources.reaction=0;s.testDice=Array(80).fill(2);
 s=run(s,{type:'NPC_ATTACK',id:'jab'});assert.equal(s.pending,null);assert.ok(s.actors.camille.received>0);assert.equal(s.actors.camille.resources.action,1);
});
test('initiative can be rolled with an empty hand; action payment happens only afterwards',()=>{
 let s=ready();s.phase='MJ';s.actors.paragraphe.initiative=-20;
 s=run(s,{type:'NPC_MOVE',point:{x:3,y:0}});s.testDice=[10];s=run(s,{type:'REACT',id:'intervene'});
 assert.equal(s.pending.kind,'intervention');assert.equal(s.actors.camille.hand.length,0);assert.equal(s.actors.camille.resources.reaction,1);
 assert.equal(s.actors.camille.resources.action,1);const before=s.rng;
 const invalid=dispatch(s,{type:'REACT',id:'act',command:{type:'CAST',id:'omen',cards:[]}});assert.ok(invalid.error);assert.equal(invalid.state,s);
 s=importSave(exportSave(s));s=run(s,{type:'REACT',id:'act',command:{type:'CAST',id:'dodge'}});
 assert.ok(has(s.actors.camille,'dodge'));assert.equal(s.actors.camille.resources.action,0);assert.equal(s.rng,before);
});
test('failed initiative consumes no cards and never commits an announced spell',()=>{
 let s=ready();s.phase='MJ';s.actors.paragraphe.initiative=100;
 s=run(s,{type:'NPC_MOVE',point:{x:3,y:0}});s.testDice=[2];const resource=structuredClone(s.actors.camille.resources);
 s=run(s,{type:'REACT',id:'intervene'});assert.equal(s.pending,null);assert.deepEqual(s.actors.camille.resources,resource);assert.equal(s.actors.camille.hand.length,0);
});
test('authorized movement preview includes its distance and remaining budget',()=>{
 let s=ready();s.phase='MJ';s.actors.paragraphe.initiative=-20;s=run(s,{type:'NPC_MOVE',point:{x:3,y:0}});s.testDice=[10];s=run(s,{type:'REACT',id:'intervene'});
 const before=JSON.stringify(s),preview=inspectIntent(s,{type:'REACT',id:'act',command:{type:'MOVE',point:{x:-8,y:4}}});assert.ok(preview.valid);assert.equal(preview.cost,5);assert.equal(preview.remaining,9);assert.equal(JSON.stringify(s),before);
});
test('Apeuré allows Analyse on fear source but forbids hostile creature targeting',()=>{
 const s=ready();fear(s);card(s);
 assert.ok(inspectIntent(s,{type:'CAST',id:'analysis',target:'paragraphe'}).valid);
 assert.ok(!inspectIntent(s,{type:'CAST',id:'omen',target:'paragraphe',cards:['royal']}).valid);
 assert.ok(!inspectIntent(s,{type:'CAST',id:'attack',target:'paragraphe'}).valid);
 assert.ok(inspectIntent(s,{type:'CAST',id:'dodge'}).valid);
});
test('Apeuré can cast at empty space, pays normally, never affects the fear source',()=>{
 let s=ready();fear(s);card(s);const hp=s.actors.paragraphe.hp;
 const cmd={type:'CAST',id:'omen',cards:['royal'],emptyTarget:true,point:{x:-7,y:1}};
 assert.ok(inspectIntent(s,cmd).valid);s=run(s,cmd);assert.equal(s.actors.camille.resources.bonus,0);assert.equal(s.actors.camille.hand.length,0);assert.equal(s.actors.paragraphe.hp,hp);assert.equal(has(s.actors.paragraphe,'marked'),false);assert.equal(s.actors.camille.knowledge,0);
});
test('fear movement tests the actual source and empty casts still obey range',()=>{
 const s=ready();fear(s);
 assert.ok(inspectIntent(s,{type:'MOVE',point:{x:-7,y:1}}).valid);
 assert.ok(!inspectIntent(s,{type:'MOVE',point:{x:-3,y:0}}).valid);
 assert.ok(!inspectIntent(s,{type:'CAST',id:'attack',emptyTarget:true,point:{x:15,y:1}}).valid);
});
test('battlemap keeps the original portrait aspect ratio and one metric scale',()=>{
 const map=tableFor(ready()).items.find(i=>i.type==='MAP');
 assert.ok(Math.abs(map.w/map.h-4620/6440)<1e-12);assert.equal(map.w,MAP.width*32);assert.equal(map.h,MAP.height*32);
});
