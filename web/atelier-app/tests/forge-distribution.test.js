// Répartition automatique du profil abstrait : totaux par joueur, économie d'action, partage des dégâts, valeurs fixées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actionEconomy, damageTotal, newDistribution, resourcesFor, splitDamage, withLocks, withSheetLocks } from '../src/forge/rules/distribution.js';
import { normalizeNpc, npcPending } from '../src/forge/rules/npc.js';
import { createNpc } from '../src/forge/model/npc.js';

const creature = (players, distribution = {}) => {
  const npc = createNpc({ name: 'Test' });
  npc.abstract.equivalentPj = players;
  npc.abstract.repartition = { ...newDistribution(), ...distribution };
  return normalizeNpc(npc);
};
const change = (npc, ...changes) => {
  const next = structuredClone(npc);
  for (const { path, value } of withLocks(npc, changes)) path.split('.').reduce((node, key, index, keys) => (index === keys.length - 1 ? (node[key] = value) : node[key]), next);
  return normalizeNpc(next);
};
const profile = npc => [npc.abstract.budgetVitalite, npc.abstract.budgetOffensif.global, npc.resources.actions, npc.resources.bonusActions, npc.resources.reactions];

test('économie d\'action : la table des ressources, sans jamais dépasser', () => {
  const table = { 1: [1, 1, 1], 2: [2, 1, 1], 3: [3, 1, 1], 3.5: [3, 1, 2], 4: [3, 2, 2], 5: [4, 2, 2], 6: [5, 2, 2], 6.5: [5, 2, 3], 7: [5, 3, 3] };
  for (const [economy, expected] of Object.entries(table)) {
    const resources = resourcesFor(Number(economy));
    assert.deepEqual(Object.values(resources), expected, economy);
    assert.equal(actionEconomy(resources), Number(economy));
  }
  assert.deepEqual(Object.values(resourcesFor(1.5)), [1, 1, 1]);
  assert.deepEqual(Object.values(resourcesFor(4.5)), [3, 2, 2]);
  assert.deepEqual(Object.values(resourcesFor(0.3)), [1, 0, 0]);
});

test('équivalent joueurs : 200 PV, 20 d6 et 1,5 d\'économie par joueur', () => {
  assert.deepEqual(profile(creature(1)), [200, 20, 1, 1, 1]);
  assert.deepEqual(profile(creature(2)), [400, 40, 3, 1, 1]);
  assert.deepEqual(profile(creature(3)), [600, 60, 3, 2, 2]);
  assert.equal(creature(3).derived.pvMax, 600);
  assert.deepEqual(npcPending(creature(3)).filter(item => /resources|pvMax|global/.test(item.path)), []);
});

test('partage des dégâts : la somme redonne le budget, les Actions en gardent la plus grande part', () => {
  for (let players = 0.25; players <= 8; players += 0.25) for (const jauge of [-50, -15, 0, 25, 50]) {
    const npc = creature(players, { jauge });
    assert.ok(Math.abs(npc.abstract.budgetOffensif.global - damageTotal(npc)) < 0.06, `${players} / ${jauge} : ${npc.abstract.budgetOffensif.global} ≠ ${damageTotal(npc)}`);
    assert.ok(npc.resources.actions * npc.abstract.budgetOffensif.action >= npc.abstract.budgetOffensif.global / 2);
  }
  assert.deepEqual(splitDamage(60, { action: 3, bonusAction: 2, reaction: 2 }), { action: 14, bonusAction: 4.5, reaction: 9 });
  assert.equal(splitDamage(20, { action: 1, bonusAction: 1, reaction: 1 }, 100).action, 20);
});

test('jauge : la résistance perdue devient des dégâts', () => {
  assert.deepEqual(profile(creature(2, { jauge: 25 })).slice(0, 2), [300, 50]);
  assert.deepEqual(profile(creature(2, { jauge: -50 })).slice(0, 2), [600, 20]);
});

test('une saisie est fixée, le reste se recalcule ; vidée, elle redevient automatique', () => {
  let npc = change(creature(3), { path: 'abstract.budgetOffensif.action', value: 10 });
  assert.deepEqual(npc.abstract.repartition.manuel, ['abstract.budgetOffensif.action']);
  assert.equal(npc.abstract.budgetOffensif.action, 10);
  assert.equal(npc.abstract.budgetOffensif.global, 60);
  npc = change(npc, { path: 'resources.actions', value: 4 }, { path: 'derived.pvMax', value: 500 });
  npc = change(npc, { path: 'abstract.equivalentPj', value: 4 });
  assert.deepEqual([npc.resources.actions, npc.derived.pvMax, npc.abstract.budgetVitalite, npc.abstract.budgetOffensif.global], [4, 500, 800, 80]);
  assert.ok(!npcPending(npc).some(item => /resources|pvMax/.test(item.path)), 'Synchroniser respecte les valeurs fixées');
  npc = change(npc, { path: 'resources.actions', value: null }, { path: 'derived.pvMax', value: 800 }, { path: 'abstract.budgetOffensif.action', value: null });
  assert.deepEqual(npc.abstract.repartition.manuel, []);
  assert.deepEqual(profile(npc), [800, 80, 5, 2, 2]);
});

test('sans répartition activée rien ne change ; un import fixe les valeurs qu\'il apporte', () => {
  const manual = createNpc({ name: 'Ancienne' });
  manual.abstract.equivalentPj = 3;
  manual.derived.pvMax = 123;
  normalizeNpc(manual);
  assert.deepEqual([manual.derived.pvMax, manual.resources.actions, manual.abstract.budgetVitalite], [123, null, null]);
  assert.deepEqual(withLocks(manual, [{ path: 'derived.pvMax', value: 5 }]), [{ path: 'derived.pvMax', value: 5 }]);
  const before = creature(2);
  const imported = structuredClone(before);
  imported.derived.pvMax = 777;
  assert.equal(normalizeNpc(withSheetLocks(before, imported)).derived.pvMax, 777);
});
