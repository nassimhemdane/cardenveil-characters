import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveImpact} from '../src/combat/impact.js';
test('armure de l’atelier : plafond de moitié et ordre parade puis armure',()=>{
 assert.equal(resolveImpact(6,4).damage,3);assert.equal(resolveImpact(20,4).damage,16);
 assert.equal(resolveImpact(20,4,10).damage,6);assert.equal(resolveImpact(7,4).damage,4);
 assert.equal(resolveImpact(20,4,10,'psychique').damage,20);
 assert.equal(resolveImpact(6,0).damage,6);
});
