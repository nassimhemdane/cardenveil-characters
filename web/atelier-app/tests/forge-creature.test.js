import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BLANK_NPC, CAPACITY_CODES, TIER_RULES, blankNpcItem, createNpc, validateNpc } from '../src/forge/model/npc.js';
import { applyCapacityCode, dominantStat, normalizeNpc, npcChecklist, npcDiagnostics, npcPending, npcSuggestions } from '../src/forge/rules/npc.js';
import { CREATURE_KINDS, generateCreatureTemplates, kindsForTier } from '../src/forge/reference/creatureTemplates.js';
import { parseImport, exportFileName, serializeSheet } from '../src/forge/model/io.js';
import { mergeImport } from '../src/forge/model/merge.js';
import { coerce } from '../src/forge/model/sheet.js';
import { NPC_SCHEMA } from '../src/forge/model/npc.js';
import * as records from '../src/forge/model/records.js';

const tracker = createRequire(fileURLToPath(new URL('../../initiative-app/package.json', import.meta.url)));
const { normalizeNpc: trackerNormalize, NpcTierRules, NpcCapacityCodes } = tracker('./common/CardenveilNpc.js');

function gargoyle() {
  const npc = createNpc({ name: 'Gargouille', random: () => 0.5 });
  Object.assign(npc.identity, { tier: 3, niveau: 7, typeCreature: 'Construct' });
  Object.assign(npc.stats, { force: 18, agilite: 12, esprit: 8, social: 8 });
  npc.weapons = [{ ...blankNpcItem('weapons'), nom: 'Griffes', de: 8, typeDegats: ['tranchant'] }, { ...blankNpcItem('weapons'), nom: 'Queue', de: 10, typeDegats: ['contondant'] }];
  return normalizeNpc(npc);
}

test('la fiche vierge et les règles sont celles du tracker Initiative', () => {
  assert.deepEqual(TIER_RULES, NpcTierRules);
  assert.deepEqual(Object.fromEntries(Object.entries(CAPACITY_CODES).map(([code, value]) => [code, { color: value.color, cost: value.cost, multiplier: value.multiplier, rank: value.rank }])), NpcCapacityCodes);
  const { definition, warnings } = trackerNormalize(structuredClone(BLANK_NPC));
  assert.deepEqual(warnings, []);
  const expected = structuredClone(BLANK_NPC);
  expected.id = definition.id;
  Object.assign(expected.derived, { mouvement: definition.derived.mouvement, initiative: definition.derived.initiative, seuilPerception: definition.derived.seuilPerception });
  expected.abstract.budgetCaracteristiques = 40;
  expected.equipment.armure.valeur = 0;   // le tracker recopie defense.armure
  assert.deepEqual(definition, expected);
});

test('normalisation : identifiants d\'armes, miroir d\'équipement, coûts selon le code', () => {
  const npc = gargoyle();
  assert.deepEqual(npc.weapons.map(weapon => weapon.id), ['griffes', 'queue']);
  assert.deepEqual(npc.equipment.armes, ['Griffes', 'Queue']);
  const capacity = applyCapacityCode({ ...blankNpcItem('capacities'), code: 'R2', usage: 'Réaction' });
  assert.deepEqual(capacity.cost, { color: 'red', total: 5 });
  assert.deepEqual(capacity.resourceCost, { actions: 0, bonusActions: 0, reactions: 1 });
  assert.equal(capacity.categorie, 'Assaut');
});

test('suggestions : règles (arrondi inférieur) puis médianes du bestiaire par tier', () => {
  const byPath = Object.fromEntries(npcSuggestions(gargoyle()).map(item => [item.path, item]));
  assert.equal(byPath['derived.initiative'].value, 2);         // 2 × ⌊(12 − 10) ÷ 2⌋
  assert.equal(byPath['derived.mouvement'].value, 10);         // mouvement de référence d'un PNJ converti (guide)
  assert.equal(byPath['derived.seuilPerception'].value, 9);    // 10 + ⌊(8 − 10) ÷ 2⌋
  assert.equal(byPath['derived.seuilMiss'].value, 1);
  assert.deepEqual([byPath['resources.actions'].value, byPath['resources.bonusActions'].value, byPath['resources.reactions'].value], [1, 1, 1]);
  assert.equal(byPath['legendaryBreaks.nombre'].value, 1);
  assert.equal(byPath['derived.pvMax'].value, 160);
  assert.equal(byPath['derived.pvMax'].kind, 'bank');
  const odd = gargoyle(); odd.stats.agilite = 13;
  assert.equal(npcSuggestions(odd).find(item => item.path === 'derived.seuilPerception').value, 9, 'jamais arrondi au supérieur');
  assert.ok(npcPending(gargoyle()).some(item => item.path === 'derived.pvMax' && item.status === 'empty'));
});

test('modèles par tier : nombre proche de la médiane, codes dans le rang, pictogrammes présents', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(tier => kindsForTier(tier).length), [2, 4, 7, 10, 14, 13]);
  assert.ok(CREATURE_KINDS.every(kind => kind.picto && kind.text && kind.tip));
  const npc = gargoyle();
  const generated = generateCreatureTemplates(npc);
  assert.equal(generated.length, 7);
  assert.equal(dominantStat(npc), 'force');
  const base = generated[0].capacity;
  assert.equal(base.code, 'AT');
  assert.deepEqual(base.damage, [{ mode: 'DB', value: 2.5, weaponId: 'griffes', damageType: 'tranchant' }]);
  assert.equal(generated[1].capacity.damage[0].weaponId, 'queue', 'l\'attaque secondaire utilise la seconde arme');
  const zone = generated.find(entry => entry.kind.id === 'zone').capacity;
  assert.equal(zone.cost.total, 5);
  assert.deepEqual(zone.save, { skill: 'athletisme', dc: 18, effectOnSuccess: 'Moitié des dégâts.' });
  assert.equal(zone.damage[0].value, 13);
  assert.ok(generated.every(entry => CAPACITY_CODES[entry.capacity.code].rank <= TIER_RULES[3].rank));
  npc.capacities = generated.map(entry => entry.capacity);
  normalizeNpc(npc);
  for (const item of npcPending(npc)) item.path.split('.').reduce((node, key, index, keys) => (index === keys.length - 1 ? (node[key] = item.value) : node[key]), npc);
  assert.deepEqual(npcDiagnostics(npc).filter(issue => issue.severity !== 'info'), []);
  assert.deepEqual(trackerNormalize(structuredClone(npc)).warnings, [], 'le tracker n\'émet aucun avertissement');
  const boss = gargoyle(); boss.identity.tier = 5;
  assert.ok(generateCreatureTemplates(boss).some(entry => entry.capacity.usage === 'Action légendaire'));
});

test('diagnostics : mêmes avertissements que le tracker', () => {
  const npc = gargoyle();
  npc.resources.actions = 2;
  npc.legendaryBreaks.nombre = 3;
  npc.passives.pioche = 4;
  npc.capacities = [{ ...blankNpcItem('capacities'), code: 'R3', cost: { color: 'red', total: 4 }, damage: [{ mode: 'DB', value: 2, weaponId: 'nope', damageType: '' }] }];
  const codes = npcDiagnostics(npc).filter(issue => issue.severity !== 'info').map(issue => issue.code).sort();
  assert.deepEqual(codes, ['breaks', 'cost', 'draw', 'rank', 'resources', 'weapon']);
  const trackerPaths = trackerNormalize(structuredClone(npc)).warnings.map(warning => warning.path).sort();
  assert.deepEqual(trackerPaths, ['capacities.0.code', 'capacities.0.cost.total', 'capacities.0.damage.0.weaponId', 'legendaryBreaks.nombre', 'passives.pioche', 'resources.actions']);
  assert.ok(npcChecklist(gargoyle()).find(item => item.id === 'weapon').done);
});

test('import, export, fusion et enregistrements pour une créature', () => {
  const npc = gargoyle();
  const parsed = parseImport(serializeSheet(npc), 'g.json');
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.sheets[0].kind, 'creature');
  assert.deepEqual(parsed.sheets[0].sheet, npc);
  assert.equal(exportFileName(npc), 'gargouille.npc.json');
  assert.ok(parseImport(JSON.stringify({ templateId: 'cardenveil-npc', identity: { tier: 9 }, stats: {} })).errors[0].includes('tier'));
  const record = records.createRecord({ kind: 'creature', name: 'Troll', now: '2026-12-18T10:00:00.000Z' });
  assert.equal(record.kind, 'creature');
  assert.equal(record.sheet.templateId, 'cardenveil-npc');
  assert.equal(records.summarize(record).kind, 'creature');
  assert.equal(records.duplicate(record).kind, 'creature');
  const merged = mergeImport(npc, parseImport(JSON.stringify({ templateId: 'cardenveil-npc', identity: { nom: 'Gargouille géante', tier: 4 }, stats: { force: 24, agilite: 10, esprit: 8, social: 10 } })).sheets[0], 'imported').sheet;
  assert.equal(merged.identity.nom, 'Gargouille géante');
  assert.equal(merged.identity.tier, 4);
  assert.equal(merged.weapons.length, 2);
  assert.equal(coerce('derived.mouvement', '6,5', NPC_SCHEMA), 6.5);
  assert.equal(coerce('derived.pvMax', '', NPC_SCHEMA), null);
  assert.equal(coerce('identity.tier', 'x', NPC_SCHEMA), undefined);
  assert.deepEqual(validateNpc(npc).filter(issue => issue.severity === 'error'), []);
});

test('la créature construite dans le navigateur reste acceptée par le tracker', () => {
  const fixture = fileURLToPath(new URL('./fixtures/forge/forge-creature.npc.json', import.meta.url));
  if (!existsSync(fixture)) return;
  const npc = JSON.parse(readFileSync(fixture, 'utf8'));
  const { warnings } = trackerNormalize(structuredClone(npc));
  assert.deepEqual(warnings, []);
  assert.ok(npc.capacities.length >= 7);
});
