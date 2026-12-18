import test from 'node:test';
import assert from 'node:assert/strict';
import {frameTableItems,worldToScreenPoint} from '../src/vttState.js';
import {createCombat,inspectIntent,quotePayment,tableFor} from '../src/combat/engine.js';
import {ability} from '../src/combat/rules.js';
test('participant framing protects HUD space at all reference desktop sizes without altering the physical grid',()=>{
 const state=createCombat('frame'),table=tableFor(state),actors=table.items.filter(i=>i.type==='CHARACTER'),original=JSON.stringify(table),insets={left:80,right:306,top:132,bottom:198};
 for(const [width,height] of [[1920,1026],[1536,810],[1366,714],[2560,1386]]){const camera=frameTableItems(actors,width,height,{insets});for(const item of actors){const point=worldToScreenPoint(item.x,item.y,width,height,camera);assert.ok(point.x>insets.left&&point.x<width-insets.right);assert.ok(point.y>insets.top&&point.y<height-insets.bottom);}assert.ok(actors[0].w*camera.zoom>=40);}
 assert.equal(JSON.stringify(table),original);
});
test('previewing valid and invalid commands never changes resources, events or the random generator',()=>{
 const s=createCombat('preview');s.phase='Joueurs';s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:1,y:0};const original=JSON.stringify(s);
 assert.ok(inspectIntent(s,{type:'MOVE',point:{x:3,y:4}}).valid);assert.ok(!inspectIntent(s,{type:'MOVE',point:{x:99,y:4}}).valid);assert.ok(inspectIntent(s,{type:'CAST',id:'attack'}).valid);assert.ok(!inspectIntent(s,{type:'CAST',id:'passage',cards:[]}).valid);assert.equal(JSON.stringify(s),original);
});
test('payment quote explains partial and excess payments using the same card values as execution',()=>{
 const s=createCombat('payment'),c=s.actors.camille;c.hand=[{id:'a',suit:'♦',numericValue:13},{id:'b',suit:'♠',numericValue:12}];
 assert.deepEqual(quotePayment(s,c,ability('passage'),['b']),{cost:10,total:1,remaining:9,overpay:0,dc:18});
 assert.deepEqual(quotePayment(s,c,ability('passage'),['a']),{cost:10,total:14,remaining:0,overpay:4,dc:22});
});
test('reaction preview does not advance pending damage rolls',()=>{
 const s=createCombat('reaction');s.pending={kind:'attack',ability:'jab',actor:'paragraphe',target:'camille',origin:{x:1,y:0},aim:{x:0,y:0},scale:1,parry:0};s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:1,y:0};const before=JSON.stringify(s);assert.ok(inspectIntent(s,{type:'REACT',id:'pass'}).valid);assert.equal(JSON.stringify(s),before);
});
