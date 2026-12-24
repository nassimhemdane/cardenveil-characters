import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLANK_SHEET } from '../src/forge/model/sheet.js';
import { DERIVED_RULES, derive, integer, modifier, pendingCalculations, racialCalculations, skillModifier } from '../src/forge/rules/derive.js';
import { canTrain, skillReport } from '../src/forge/rules/skills.js';
import { capacityCost, capacityReport, incantationStat } from '../src/forge/rules/capacities.js';
import { aspectReport, canWriteAspect } from '../src/forge/rules/narrative.js';
import { checklist, deviations } from '../src/forge/rules/summary.js';
import { RACES, SKILLS, matchRace } from '../src/forge/reference/index.js';
import { blankItem, coerce, validateSheet } from '../src/forge/model/sheet.js';
import { skillBonusChanges, syncSkillBonuses, synchronization, normalizeSheet } from '../src/forge/rules/sync.js';
import { addItem, equipItem, findTemplate, garde, handSlots, itemFromTemplate, paradeModifier, removeItem, unequipItem } from '../src/forge/rules/equipment.js';
import { ARCHETYPES, KINDS, detectArchetype, generateTemplates } from '../src/forge/reference/capacityTemplates.js';
import { findPicto, loadPictoLibrary, pictoFromImage, searchPictos } from '../src/forge/reference/pictos.js';
import { diagnoseStats, malusCount } from '../src/forge/rules/diagnose.js';

const sheetWith = (stats, trained = []) => {
  const sheet = structuredClone(BLANK_SHEET);
  Object.assign(sheet.stats, stats);
  trained.forEach(skill => { sheet.skills[skill].trained = true; });
  return sheet;
};
const values = sheet => Object.fromEntries(derive(sheet).filter(entry => entry.rule.group !== 'skills').map(entry => [entry.rule.path, entry.computed]));

test('modificateur : toujours arrondi à l\'inférieur', () => {
  assert.deepEqual([0, 5, 8, 9, 10, 11, 14, 18, 20].map(modifier), [-5, -3, -1, -1, 0, 0, 2, 4, 5]);
});

test('aucune règle n\'arrondit au supérieur, même avec des valeurs impaires', () => {
  const odd = values(sheetWith({ force: 13, agilite: 13, esprit: 13, social: 13 }));
  assert.equal(odd['derived.mouvement'], 11);              // 5 + ⌊13/2⌋
  assert.equal(odd['abilityControls.knownAbilities'], 7);  // ⌊13/2⌋ + 1
  assert.equal(odd['derived.canalisation'], 1);
  assert.equal(odd['defense.bonus'], 1);                   // mod. d'Agilité ⌊3/2⌋
  const low = values(sheetWith({ force: 7, agilite: 7, esprit: 7, social: 7 }));
  assert.equal(low['defense.bonus'], -2);                  // ⌊−3/2⌋
  assert.equal(low['resources.tokens.force'], 0);          // max(0, 1 − 2)
});

test('valeurs de création conformes aux formules confirmées', () => {
  const sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 }, ['perception', 'resilience']);
  assert.deepEqual(values(sheet), {
    'derived.pvMax': 130,
    'derived.mouvement': 11,
    'derived.initiative': 2,
    'derived.perceptionPassive': 16,
    'derived.volonte': 4,
    'derived.canalisation': 3,
    'abilityControls.knownAbilities': 9,
    'defense.deflexion': 0,
    'defense.gardeBonus': 0,
    'defense.bonus': 1,
    'defense.parade': 1,
    'defense.armure': 0,
    'resources.tokens.force': 3,
    'resources.tokens.agilite': 2,
    'resources.tokens.esprit': 4,
    'resources.tokens.social': 1,
  });
});

test('compétence maîtrisée : modificateur doublé, y compris négatif', () => {
  assert.equal(skillModifier(sheetWith({ esprit: 16 }, ['perception']), 'perception', 'esprit'), 6);
  assert.equal(skillModifier(sheetWith({ esprit: 6 }, ['perception']), 'perception', 'esprit'), -4);
  assert.equal(skillModifier(sheetWith({ esprit: 6 }), 'perception', 'esprit'), -2);
});

test('statut de chaque valeur et calculs à appliquer', () => {
  const sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 });
  sheet.derived.pvMax = 130;
  sheet.derived.mouvement = '11';
  sheet.derived.initiative = 4;
  const byPath = Object.fromEntries(derive(sheet).map(entry => [entry.rule.path, entry.status]));
  assert.equal(byPath['derived.pvMax'], 'match');
  assert.equal(byPath['derived.mouvement'], 'match');
  assert.equal(byPath['derived.initiative'], 'differs');
  assert.equal(byPath['derived.canalisation'], 'empty');
  const pending = pendingCalculations(sheet);
  assert.ok(pending.some(change => change.path === 'derived.initiative' && change.value === 2 && change.from === 4));
  assert.ok(!pending.some(change => change.path === 'derived.pvMax'));
});

test('calcul impossible si une caractéristique n\'est pas un entier : rien n\'est inventé', () => {
  const sheet = sheetWith({ force: 'douze' });
  const pv = derive(sheet).find(entry => entry.rule.path === 'derived.pvMax');
  assert.equal(pv.status, 'unavailable');
  assert.ok(!pendingCalculations(sheet).some(change => change.path === 'derived.pvMax'));
});

test('chaque règle est sourcée et a une formule lisible', () => {
  for (const rule of DERIVED_RULES) {
    assert.ok(rule.id && rule.path && rule.label && rule.formula && rule.source, rule.id);
    assert.doesNotMatch(rule.formula, /⌈|ceil/);
  }
  assert.equal(new Set(DERIVED_RULES.map(rule => rule.path)).size, DERIVED_RULES.length);
});

test('diagnostics de création : budget, parité, bornes, malus', () => {
  assert.deepEqual(diagnoseStats(sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 })).issues, []);
  const report = diagnoseStats(sheetWith({ force: 20, agilite: 13, esprit: 4, social: 0 }));
  assert.equal(report.total, 37);
  assert.equal(report.remaining, 15);
  assert.deepEqual(report.issues.map(issue => issue.code), ['stats.budget', 'stats.range', 'stats.even', 'stats.malus', 'stats.malus']);
  assert.match(report.issues[0].message, /15 points restants à répartir sur 52/);
  assert.deepEqual([6, 5, 4, 2, 0].map(malusCount), [0, 0, 1, 2, 3]);
  assert.equal(integer(' 12 '), 12);
  assert.equal(integer('12a'), null);
});

const withRace = (race, stats, trained = []) => { const sheet = sheetWith(stats, trained); sheet.identity.race = race; return sheet; };
const train = (sheet, ids) => { ids.forEach(id => { sheet.skills[id].trained = true; }); return sheet; };

test('maîtrises : 4 au total, plafonnées par le modificateur', () => {
  const sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 });
  let report = skillReport(sheet);
  assert.equal(report.budget, 4);
  assert.deepEqual(report.groups.map(group => group.cap), [2, 1, 3, 0]);
  assert.equal(canTrain(sheet, 'persuasion').ok, false);           // Social mod 0 → aucune
  assert.match(canTrain(sheet, 'persuasion').reason, /Plafond de Social : aucune maîtrise/);
  train(sheet, ['acrobaties']);
  assert.equal(canTrain(sheet, 'discretion').ok, false);           // Agilité mod +1 → 1
  assert.match(canTrain(sheet, 'discretion').reason, /Plafond d'Agilité : 1 maîtrise au plus/);
  train(sheet, ['athletisme', 'arcanes', 'perception']);
  report = skillReport(sheet);
  assert.equal(report.trained, 4);
  assert.match(canTrain(sheet, 'culture').reason, /Les 4 maîtrises de création sont déjà choisies/);
  assert.equal(canTrain(sheet, 'arcanes').ok, true);               // retirer reste possible
  assert.deepEqual(report.issues, []);
});

test('maîtrises raciales : Humain +2 et Demi-Elfe +1 peuvent dépasser le plafond', () => {
  const human = withRace('Humain', { force: 14, agilite: 12, esprit: 16, social: 10 });
  assert.equal(skillReport(human).budget, 6);
  assert.equal(canTrain(human, 'persuasion').ok, true);
  assert.match(canTrain(human, 'persuasion').reason, /maîtrise raciale \(Humain\)/);
  train(human, ['persuasion', 'tromperie']);
  assert.equal(canTrain(human, 'dressage').ok, false);              // les 2 dépassements sont utilisés
  assert.deepEqual(skillReport(human).issues, []);
  const halfElf = withRace('Demi Elf', { force: 14, agilite: 12, esprit: 16, social: 10 }, ['persuasion']);
  assert.equal(skillReport(halfElf).budget, 5);
  assert.equal(canTrain(halfElf, 'tromperie').ok, false);
  const dwarf = withRace('Nain', { force: 14, agilite: 12, esprit: 16, social: 10 }, ['persuasion']);
  assert.match(skillReport(dwarf).issues[0].message, /Social : 1 maîtrise pour un plafond de 0/);
});

test('bonus de compétence : calculés et comparés à la fiche', () => {
  const sheet = sheetWith({ esprit: 16 }, ['arcanes']);
  sheet.skills.arcanes.bonus = 3;
  const arcanes = derive(sheet).find(entry => entry.rule.path === 'skills.arcanes.bonus');
  assert.equal(arcanes.computed, 6);
  assert.equal(arcanes.status, 'differs');
});

test('bonus raciaux : proposés à part, jamais appliqués d\'office', () => {
  const dwarf = withRace('Nain', { force: 14, agilite: 12, esprit: 16, social: 10 });
  dwarf.derived.pvMax = 130;
  const pv = derive(dwarf).find(entry => entry.rule.path === 'derived.pvMax');
  assert.equal(pv.status, 'match');
  assert.equal(pv.racial.value, 158);                               // 130 + 2 × 14
  assert.deepEqual(racialCalculations(dwarf).map(change => [change.path, change.value]), [['derived.pvMax', 158]]);
  dwarf.derived.pvMax = 158;
  assert.equal(derive(dwarf).find(entry => entry.rule.path === 'derived.pvMax').status, 'racial');
  assert.ok(!pendingCalculations(dwarf).some(change => change.path === 'derived.pvMax'));
  assert.deepEqual(racialCalculations(dwarf), []);
  const human = withRace('Humain', { social: 12 });
  assert.equal(racialCalculations(human).find(change => change.path === 'resources.tokens.social').value, 4);
  const centaur = withRace('Centaure', { agilite: 13 });
  assert.equal(racialCalculations(centaur).find(change => change.path === 'derived.mouvement').value, 16); // ⌊11 × 1,5⌋
  assert.deepEqual(racialCalculations(withRace('Orque', { force: 14 })), []);
});

test('races : reconnaissance des orthographes des fiches publiées', () => {
  assert.equal(RACES.length, 26);
  const id = text => matchRace(text)?.race.id ?? null;
  assert.equal(id('Haut Elfe'), 'haut-elfe');
  assert.equal(id('Tiffelin'), 'tieffelin');
  assert.equal(id('Haleflin'), 'halflin');
  assert.equal(id('Demi Orc'), 'demi-orque');
  assert.deepEqual(matchRace('Drakéide foudre'), { race: RACES.find(race => race.id === 'drakeide'), exact: false });
  assert.equal(id('Cochon Nain'), null);
  assert.equal(id(''), null);
});

test('capacités : réduction d\'incantation, coût total et limite', () => {
  const sheet = sheetWith({ esprit: 16 });
  const capacity = blankItem('capacities');
  Object.assign(capacity, { incantation: 'Esprit' });
  Object.assign(capacity.cost, { base: 12, incantationReduction: 6, colorReduction: 1 });
  assert.deepEqual(capacityCost(sheet, capacity), {
    incantation: { value: 6, formula: 'Esprit − 10' },
    total: { value: 5, formula: 'base − incantation − couleur − éveil − maîtrise d\'arme' },
  });
  assert.equal(incantationStat('agilite').id, 'agilite');
  assert.equal(capacityCost(sheet, { ...capacity, incantation: 'Esprit Force' }).incantation, null);
  sheet.capacities = [capacity, capacity, capacity];
  sheet.abilityControls.knownAbilities = 2;
  assert.match(capacityReport(sheet).issues[0].message, /3 capacités pour 2/);
});

test('aspects : 4 au choix parmi 8', () => {
  const sheet = structuredClone(BLANK_SHEET);
  Object.assign(sheet.narrative, { cicatrices: 'a', instinct: 'b', croyances: '<p>c</p>', reputation: 'd' });
  const report = aspectReport(sheet);
  assert.equal(report.count, 4);
  assert.equal(canWriteAspect(sheet, 'pulsion').ok, false);
  assert.equal(canWriteAspect(sheet, 'cicatrices').ok, true);
  sheet.narrative.croyances = '<p> </p>';
  assert.equal(canWriteAspect(sheet, 'pulsion').ok, true);
});

test('synthèse : liste de contrôle et écarts', () => {
  const sheet = withRace('Humain', { force: 14, agilite: 12, esprit: 16, social: 10 }, ['athletisme', 'acrobaties', 'arcanes', 'perception', 'persuasion', 'tromperie']);
  sheet.identity.nom = 'Aldra';
  const done = Object.fromEntries(checklist(sheet).map(item => [item.id, item.done]));
  assert.deepEqual(done, { name: true, race: true, stats: true, skills: true, totem: false, capacities: false, background: false, goal: false, aspects: false });
  const sections = deviations(sheet).map(issue => issue.section);
  assert.ok(sections.includes('derivees'));
  assert.ok(!sections.includes('competences'));
});

test('saisie typée selon le contrat du core', () => {
  assert.equal(coerce('capacities.3.cost.base', '12'), 12);
  assert.equal(coerce('capacities.3.cost.base', 'douze'), undefined);
  assert.equal(coerce('weapons.0.critique', '19-20'), '19-20');
  assert.equal(coerce('weapons.0.critique', '2'), 2);
  assert.equal(coerce('totem.nom', 'Miroir'), 'Miroir');
  assert.deepEqual(SKILLS.map(skill => skill.id), Object.keys(BLANK_SHEET.skills));
});

test('équipement : déflexion, armure, volonté, initiative et vitesse', () => {
  const sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 }, ['resilience']);
  Object.assign(sheet.equipment.casque, { deflexion: 1, volonte: 2 });
  Object.assign(sheet.equipment.plastron, { deflexion: '2', armure: 3 });
  Object.assign(sheet.equipment.gantelets, { initiative: 1 });
  Object.assign(sheet.equipment.bottes, { vitesse: 2 });
  const v = values(sheet);
  assert.equal(v['defense.deflexion'], 3);
  assert.equal(v['defense.armure'], 3);
  assert.equal(v['derived.volonte'], 6);       // 2 × mod Force (+2) + casque 2
  assert.equal(v['derived.initiative'], 3);    // 12 − 10 + 1
  assert.equal(v['derived.mouvement'], 13);    // 5 + 6 + 2
  sheet.equipment.casque.deflexion = '+1 contre le feu';
  assert.equal(values(sheet)['defense.deflexion'], null, 'un texte libre ne doit pas être additionné');
});

test('synchroniser : calculs, équipement, bonus raciaux et coûts des capacités en une fois', () => {
  const sheet = withRace('Drakéide', { force: 14, agilite: 12, esprit: 16, social: 10 });
  sheet.equipment.plastron.armure = 3;
  const capacity = blankItem('capacities');
  Object.assign(capacity, { name: 'Souffle', incantation: 'Esprit' });
  capacity.cost.base = 12;
  sheet.capacities = [capacity];
  const changes = Object.fromEntries(synchronization(sheet).map(change => [change.path, change.value]));
  assert.equal(changes['derived.pvMax'], 130);
  assert.equal(changes['defense.armure'], 4);                      // plastron 3 + écailles 1
  assert.equal(changes['capacities.0.cost.incantationReduction'], 6);
  assert.equal(changes['capacities.0.cost.total'], 6);              // calculé après l'incantation
  assert.equal(changes['skills.arcanes.bonus'], 3);
  for (const [path, value] of Object.entries(changes)) path.split('.').reduce((node, key, i, keys) => (i === keys.length - 1 ? (node[key] = value) : node[key]), sheet);
  assert.deepEqual(synchronization(sheet), [], 'une fiche synchronisée ne propose plus rien');
  assert.equal(derive(sheet).find(entry => entry.rule.path === 'defense.armure').status, 'racial');
});

test('bonus de compétence : réécrits automatiquement', () => {
  const sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 }, ['arcanes']);
  assert.equal(skillBonusChanges(sheet).length, 10);   // les 6 compétences de Social (mod 0) valent déjà 0
  syncSkillBonuses(sheet);
  assert.equal(sheet.skills.arcanes.bonus, 6);
  assert.equal(sheet.skills.persuasion.bonus, 0);
  assert.equal(sheet.skills.athletisme.bonus, 2);
  assert.deepEqual(skillBonusChanges(sheet), []);
});

test('équipement : sac, mains, pièces, parade — tout reste dans le format rpsheet', () => {
  let sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 });
  sheet = addItem(sheet, itemFromTemplate(findTemplate('Épée longue'))).sheet;
  assert.equal(sheet.inventoryItems[0].type, 'Arme');
  assert.equal(sheet.weapons[0].nom, 'Épée longue');
  assert.equal(sheet.weapons[0].de, '1d8');
  assert.equal(handSlots(sheet).main, null);
  sheet = equipItem(sheet, 0, 'main');
  assert.equal(handSlots(sheet).main, 0);
  assert.equal(garde(sheet), 4);
  assert.equal(paradeModifier(sheet), 3);                                  // épée droite : Force +2 + Agilité +1
  sheet = addItem(sheet, itemFromTemplate(findTemplate('Bouclier'))).sheet;
  sheet = equipItem(sheet, 0, 'off');
  assert.deepEqual([handSlots(sheet).main, handSlots(sheet).off], [1, 0]);
  assert.equal(paradeModifier(sheet), 2);                                  // bouclier : Force
  sheet = addItem(sheet, itemFromTemplate(findTemplate('Espadon (grande épée)'))).sheet;
  sheet = equipItem(sheet, 0, 'main');
  assert.equal(handSlots(sheet).twoHanded, true);
  assert.equal(handSlots(sheet).off, null, 'une arme à deux mains libère la main secondaire');
  assert.equal(garde(sheet), 6);
  const plastron = itemFromTemplate(findTemplate('Plastron'));
  plastron.equipmentData.armure = 3;
  plastron.equipmentData.deflexion = 1;
  sheet = addItem(sheet, plastron).sheet;
  sheet = equipItem(sheet, 0, 'plastron');
  assert.equal(sheet.equipment.plastron.armure, 3);
  assert.deepEqual(Object.keys(sheet.equipment.plastron).sort(), Object.keys(BLANK_SHEET.equipment.plastron).sort());
  const v = values(sheet);
  assert.equal(v['defense.deflexion'], 1);
  assert.equal(v['defense.gardeBonus'], 6);
  assert.equal(v['defense.parade'], 1 + 6 + 3);
  sheet = unequipItem(sheet, 0);
  assert.equal(sheet.equipment.plastron.nom, '');
  sheet = removeItem(sheet, 1);                                            // l'espadon
  assert.ok(!sheet.weapons.some(line => line.nom.startsWith('Espadon')));
  assert.equal(validateSheet(sheet).filter(issue => issue.severity === 'error').length, 0);
  assert.equal('slotHint' in sheet.inventoryItems[0], false);
});

test('normalisation : une pièce équipée suit ses propres champs', () => {
  let sheet = sheetWith({ force: 14, agilite: 12, esprit: 16, social: 10 });
  const casque = itemFromTemplate(findTemplate('Casque'));
  sheet = equipItem(addItem(sheet, casque).sheet, 0, 'casque');
  sheet.inventoryItems[0].equipmentData.volonte = 2;
  normalizeSheet(sheet);
  assert.equal(sheet.equipment.casque.volonte, 2);
});

test('archétypes : 20 combinaisons, détection par écart de 4', () => {
  assert.equal(ARCHETYPES.length, 20);
  assert.deepEqual(ARCHETYPES.filter(a => a.kind === 1).map(a => a.id), ['force', 'agilite', 'esprit', 'social']);
  assert.equal(ARCHETYPES.filter(a => a.kind === 2).length, 12);
  assert.equal(ARCHETYPES.filter(a => a.kind === 3).length, 4);
  assert.equal(detectArchetype(sheetWith({ force: 6, agilite: 14, esprit: 18, social: 14 })).id, 'esprit');
  assert.equal(detectArchetype(sheetWith({ force: 6, agilite: 16, esprit: 18, social: 12 })).id, 'esprit-agilite');
  assert.equal(detectArchetype(sheetWith({ force: 6, agilite: 16, esprit: 16, social: 14 })).id, 'agilite-esprit-social');
  assert.equal(detectArchetype(sheetWith({ force: 12, agilite: 14, esprit: 14, social: 12 })), null);
});

test('modèles : 8 capacités qui respectent les contraintes de construction', () => {
  const sheet = sheetWith({ force: 6, agilite: 16, esprit: 18, social: 12 });
  const generated = generateTemplates(sheet, detectArchetype(sheet));
  assert.equal(generated.length, 8);
  const caps = generated.map(entry => entry.capacity);
  const count = (fn) => caps.filter(fn).length;
  for (const color of ['diamond', 'club', 'heart', 'spade']) assert.equal(count(c => c.cost.color === color), 2, color);
  assert.ok(count(c => /bonus/i.test(c.usage)) >= 2);
  assert.ok(count(c => /réaction/i.test(c.usage)) >= 1);
  assert.ok(count(c => /concentration/i.test(c.usage)) >= 1);
  assert.ok(caps.some(c => /immobilisée ou étourdie/.test(c.description)), 'contrôle dur');
  assert.ok(caps.some(c => /réaction à une attaque/.test(c.description)), 'réaction protectrice');
  assert.ok(caps.some(c => /Déplacez-vous/.test(c.description)), 'mobilité');
  assert.ok(caps.some(c => /gagnez un avantage/.test(c.description)), 'renforcement');
  assert.ok(caps.some(c => /Totem/.test(c.description)), 'signature liée au Totem');
  assert.deepEqual(new Set(caps.map(c => c.incantation)), new Set(['Esprit', 'Agilité']));
  const zone = caps[0];
  assert.equal(zone.cost.base, 18);                       // médiane ♦ Action de la banque
  assert.equal(zone.cost.incantationReduction, 8);        // Esprit 18 − 10
  assert.equal(zone.cost.total, 10);
  assert.ok(KINDS.every(kind => kind.picto));
  const full = structuredClone(BLANK_SHEET); full.capacities = caps;
  assert.equal(validateSheet(full).filter(issue => issue.severity === 'error').length, 0);
});

test('pictogrammes : recherche en français et lecture d\'un choix', () => {
  assert.ok(searchPictos('bouclier').some(picto => picto.id === 'delapouite--barrier'));
  assert.ok(searchPictos('teleport').some(picto => picto.id === 'lorc--teleport'));
  assert.equal(searchPictos('zzzz').length, 0);
  const svg = '<svg data-forge-picto="lorc--aura" data-forge-color="#9e2535"></svg>';
  const image = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  assert.deepEqual(pictoFromImage(image).color, '#9e2535');
  assert.equal(pictoFromImage(image).picto.id, 'lorc--aura');
  assert.equal(pictoFromImage('data:image/webp;base64,xx'), null);
});

test('bibliothèque de pictogrammes : annotée, monochrome, créditée et cherchable en français', async () => {
  const pictos = new URL('../../public/pictos/', import.meta.url);
  const text = path => readFileSync(new URL(path, pictos), 'utf8');
  const library = await loadPictoLibrary(async () => ({ ok: true, json: async () => JSON.parse(text('library.json')) }));
  assert.ok(library.length > 3500);
  assert.equal(new Set(library.map(picto => picto.id)).size, library.length);
  const model = new Set(JSON.parse(text('model/index.json')).icons.map(ref => ref.replace('/', '--')));
  const added = library.filter(picto => picto.category);
  assert.ok(added.length > 700);
  for (const picto of library) {
    assert.ok(model.has(picto.id), picto.id);
    assert.ok(picto.credit && picto.keywords.length, picto.id);
  }
  for (const picto of added) {
    const svg = text(`bank/${picto.id}.svg`);
    assert.match(svg, /viewBox="0 0 512 512"/, picto.id);
    assert.deepEqual([...new Set(svg.match(/(?:fill|stroke)="[^"]*"/g))].filter(paint => !/"(#000|none)"/.test(paint)), [], picto.id);
    assert.doesNotMatch(picto.credit, /NC|ND/, picto.id);
  }
  const first = query => searchPictos(query, 20, library).map(picto => picto.id);
  assert.ok(first('licorne').includes('pinhead--unicorn-rearing'));
  assert.ok(first('rune soleil').includes('noto--rune-sowilo-sun'));
  assert.ok(!library.some(picto => /volleyball|cloud-download|ak47|bird-twitter/.test(picto.id)));
  assert.equal(findPicto('armoria--ouroboros').file, '/pictos/bank/armoria--ouroboros.svg');
  assert.equal(findPicto('n\'importe quoi'), null);
});
