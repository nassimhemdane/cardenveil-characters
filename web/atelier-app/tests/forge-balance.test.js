import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceChanges, capacityBalance, expectedCategory, expectedDb, expectedDc, missThreshold, offensiveBudget, statBudget, vitality } from '../src/forge/rules/balance.js';
import { generateCreatureTemplates } from '../src/forge/reference/creatureTemplates.js';
import { createNpc, blankNpcItem } from '../src/forge/model/npc.js';
import { normalizeNpc, npcDiagnostics, npcSuggestions } from '../src/forge/rules/npc.js';

const tiamat = () => ({
  stats: { force: 24, agilite: 10, esprit: 8, social: 10 }, identity: { niveau: 25, tier: 6 },
  abstract: { equivalentPj: 3, budgetVitalite: 850, regenerationParRound: 40, budgetOffensif: { action: 13, bonusAction: 8, reaction: 12 } },
  resources: { actions: 5, bonusActions: 1, reactions: 2 },
  weapons: [{ id: 'morsure', nom: 'Morsure', de: 12, caracteristique: 'force', bonusDegats: 2, proprietes: [] }],
  capacities: [],
});

test('exemples du guide : espérance d\'un DB, budget global, VB, DB, vitalité', () => {
  const npc = tiamat();
  const db = expectedDb(npc.weapons[0], npc);
  assert.equal(db.expected.toFixed(2), '15.26');          // d12, +9, Miss 1 (§7.5)
  assert.equal(db.perDb.toFixed(2), '4.36');
  assert.equal(offensiveBudget(npc).global, 85);           // 5 × 13 + 1 × 8 + 0,5 × 2 × 12 (§5.3)
  assert.equal(capacityBalance(npc, { code: 'R3', usage: 'Action', nature: 'degats', damage: [{ mode: 'VB', value: 1 }] }).value, 21);   // 20,8 → 21 (§7.7)
  const strike = capacityBalance(npc, { code: 'AT', usage: 'Action', nature: 'degats', damage: [{ mode: 'DB', value: 1, weaponId: 'morsure' }] });
  assert.equal(strike.theoretical, 9.75);
  assert.equal(strike.value, 2.5);                         // 2,24 DB → 2,5 (légère surestimation)
  assert.equal(capacityBalance(npc, { code: 'N2', usage: 'Action', nature: 'soft-cc', damage: [{ mode: 'VB', value: 1 }] }).value, 8);   // 13 × 1,3 × 50 % = 8,45
  assert.equal(capacityBalance(npc, { code: 'N3', usage: 'Action', nature: 'hard-cc', damage: [] }).value, 0);
  assert.equal(capacityBalance(npc, { code: 'N2', usage: 'Bonus Action', nature: 'soin' }).value, 5);   // 8 × 1,3 = 10,4 d6 → soin 5 d6
  const life = vitality(npc);
  assert.equal(life.healing, 120);
  assert.equal(life.correction, 60);
  assert.equal(life.final, 790);                            // §9.2
  assert.equal(statBudget(25), 70);
  assert.deepEqual([10, 9, 8, 7, 6].map(missThreshold), [1, 2, 2, 3, 3]);
  assert.equal(expectedDc(npc, { incantation: 'Force' }), 24);
  assert.equal(expectedCategory('soft-cc', 'Bonus Action'), 'N');
  assert.equal(expectedCategory('soft-cc', 'Action'), 'R');
  assert.equal(expectedCategory('degats', 'Action'), 'R');
});

test('finesse et protection : explosion avec le mod. d\'Agilité, PV économisés', () => {
  const npc = { stats: { force: 10, agilite: 16, esprit: 10, social: 10 }, abstract: { equivalentPj: 3, budgetVitalite: 800, reductionDegats: 0.5, reductionRounds: 1 } };
  const dagger = expectedDb({ de: 4, caracteristique: 'agilite', bonusDegats: 0, proprietes: ['Finesse', 'Légère'] }, npc);
  assert.equal(dagger.finesse, true);
  assert.equal(dagger.expected.toFixed(3), (((2 + 3) + (3 + 3) + (4 + 3) + (2.5 + 3) * (4 / 3)) / 4).toFixed(3));   // Miss 1, +3 (Agilité), explosion +3
  const life = vitality(npc);
  assert.equal(life.saved, 75);                             // 50 × 3 × 0,5 × 1 round (§9.4)
  assert.equal(life.correction, 37.5);
  assert.equal(life.final, 762);
});

test('équilibrer : dégâts et DC de toutes les capacités, diagnostics informatifs', () => {
  const npc = normalizeNpc({ ...createNpc({ name: 'Boss' }), ...tiamat() });
  npc.capacities = generateCreatureTemplates(npc).map(entry => entry.capacity);
  normalizeNpc(npc);
  assert.ok(npc.capacities.every(capacity => capacity.nature));
  const zone = npc.capacities.find(capacity => capacity.name === 'Frappe de zone');
  assert.equal(zone.save.dc, 24, 'DC = Force 24 dès la génération');
  const changes = balanceChanges(npc);
  assert.ok(changes.some(change => change.path.endsWith('damage.0.value')));
  for (const change of changes) change.path.split('.').reduce((node, key, index, keys) => (index === keys.length - 1 ? (node[key] = change.value) : node[key]), npc);
  assert.deepEqual(balanceChanges(npc), []);
  assert.equal(zone.damage[0].value, 17);                   // 13 × 1,3 = 16,9 VB
  assert.ok(!npcDiagnostics(npc).some(issue => issue.code === 'budget' || issue.code === 'dc'));
  npc.derived.pvMax = 100;
  assert.ok(npcDiagnostics(npc).some(issue => issue.code === 'vitality'));
  assert.equal(npcSuggestions(npc).find(item => item.path === 'derived.pvMax').value, 790);
  assert.equal(npcSuggestions(npc).find(item => item.path === 'derived.mouvement').value, 10);
  npc.capacities[2].nature = 'hard-cc';                     // un Assaut déclaré contrôle lourd
  assert.ok(npcDiagnostics(npc).some(issue => issue.code === 'category'));
  const item = blankNpcItem('capacities');
  assert.equal(item.code, 'AT');
});

// Profil abstrait : nature déduite (catégorisation cachée) et synchronisation PV + dégâts + DC.
import { abstractChanges, applyAbstract, effectiveNature, inferNature } from '../src/forge/rules/balance.js';

const abstractNpc = () => ({
  templateId: 'cardenveil-npc', id: 'test', identity: { nom: 'Chasseur', tier: 4, niveau: 12 },
  stats: { force: 16, agilite: 14, esprit: 12, social: 15 },
  derived: { pvMax: 100 }, resources: { actions: 2, bonusActions: 1, reactions: 1 },
  weapons: [{ id: 'lance', nom: 'Lance', de: 10, caracteristique: 'force', bonusDegats: 2, typeDegats: ['Perçant'], proprietes: [] }],
  abstract: { equivalentPj: 3, budgetVitalite: 400, regenerationParRound: 10, budgetOffensif: { action: 10, bonusAction: 6, reaction: 8 } },
  capacities: [
    { name: 'Coup de lance', code: 'AT', usage: 'Action', damage: [{ mode: 'DB', value: 1, weaponId: 'lance' }] },
    { name: 'Souffle brûlant', code: 'R2', usage: 'Action', description: 'Un cône de feu de 6 m.', damage: [] },
    { name: 'Regard pétrifiant', code: 'N3', usage: 'Action', description: 'La cible est pétrifiée 1 round.', save: { skill: 'athletisme', dc: 10 }, incantation: 'Force', damage: [] },
    { name: 'Croc-en-jambe', code: 'N1', usage: 'Bonus Action', description: 'Inflige des dégâts et met la cible à terre.', damage: [] },
  ],
});

test('nature déduite du texte quand le concepteur ne la fixe pas', () => {
  const [attack, breath, gaze, trip] = abstractNpc().capacities;
  assert.equal(inferNature(attack), 'degats');
  assert.equal(inferNature(breath), 'degats');
  assert.equal(inferNature(gaze), 'hard-cc');
  assert.equal(inferNature(trip), 'soft-cc');
  assert.equal(inferNature({ name: 'Soin du chef', description: 'Soigne un allié.' }), 'soin');
  assert.deepEqual(effectiveNature({ ...gaze, nature: 'degats' }).inferred, false);
});

test('synchronisation sur le profil abstrait : PV, valeur des dégâts et DC', () => {
  const npc = abstractNpc();
  const changes = applyAbstract(npc, { createDamage: true });
  assert.equal(npc.derived.pvMax, 385); // 400 − ½ × 3 × 10
  assert.equal(npc.capacities[1].damage[0].mode, 'VB');
  assert.equal(npc.capacities[1].damage[0].value, 13); // 10 × 1,3 × 100 %
  assert.equal(npc.capacities[2].damage.length, 0); // contrôle lourd : pas de dégâts
  assert.equal(npc.capacities[2].save.dc, 16); // DC = Force
  assert.equal(npc.capacities[3].damage[0].value, 3); // 6 × 1 × 50 %
  assert.ok(npc.capacities[0].damage[0].value >= 0.5 && npc.capacities[0].damage[0].value % 0.5 === 0);
  assert.ok(changes.length >= 4);
  assert.deepEqual(abstractChanges(npc), []);
});

test('option automatique : la Forge resynchronise à chaque modification', () => {
  const npc = abstractNpc();
  npc.abstract.equilibrageAuto = true;
  npc.capacities[1].damage = [{ mode: 'VB', value: 40 }];
  normalizeNpc(npc);
  assert.equal(npc.capacities[1].damage[0].value, 13);
  assert.equal(npc.derived.pvMax, 385);
  const manual = abstractNpc();
  manual.capacities[1].damage = [{ mode: 'VB', value: 40 }];
  normalizeNpc(manual);
  assert.equal(manual.capacities[1].damage[0].value, 40);
});
