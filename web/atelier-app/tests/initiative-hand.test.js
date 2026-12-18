import test from "node:test";
import assert from "node:assert/strict";
import {choosePayment} from "../src/initiativeHand.js";

test("main MJ : couleur, valeur exacte, verrou et insuffisance",()=>{
  const hand=[2,4,6,9,10].map(n=>({id:String(n),numericValue:n-1,isRed:n!==10}));
  const player={hand,grayedCards:["9"]};
  const pay=(amount,color)=>choosePayment(player,amount,color).map(c=>c.id);
  assert.deepEqual(pay(6,"red"),["6"]);
  assert.deepEqual(pay(10,"red"),["4","6"]);
  assert.deepEqual(pay(7,"red"),["2","6"]);
  assert.deepEqual(pay(12,"black"),[]);
  player.spiritBounds=4;
  assert.deepEqual(pay(10,"red"),[]);
  assert.deepEqual(pay(10,"black"),["10"]);
});
