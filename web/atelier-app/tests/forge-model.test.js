import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BLANK_SHEET, createSheet, intOrText, validateSheet, withDefaults } from '../src/forge/model/sheet.js';
import { parseImport, serializeSheet, exportFileName } from '../src/forge/model/io.js';
import * as records from '../src/forge/model/records.js';
import { createMemoryRepository } from '../src/forge/store/repository.js';

const FIXTURES = fileURLToPath(new URL('./fixtures/forge/', import.meta.url));
const fixture = name => readFileSync(FIXTURES + name, 'utf8');
const NOW = '2026-12-18T10:00:00.000Z';
const seeded = () => { let n = 0; return () => ((n++ * 7) % 36) / 36; };

/** Fiche de référence produite par les fonctions de la Forge (chargée aussi par le core Python). */
function referenceSheet() {
  let record = records.createRecord({ now: NOW, random: seeded() });
  record = records.editSheet(record, sheet => {
    sheet.identity.nom = 'Aldra Venn';
    sheet.identity.race = 'Demi-Elfe';
    sheet.identity.niveau = intOrText('1');
    sheet.identity.joueur = 'Table du jeudi';
  }, NOW);
  return record.sheet;
}

test('la fiche vierge est celle du core', () => {
  const sheet = createSheet({ now: NOW, random: seeded() });
  assert.deepEqual(validateSheet(sheet), []);
  assert.equal(sheet.schemaVersion, 1);
  assert.match(sheet.id, /^personnage-[a-z0-9]{6}$/);
  assert.deepEqual({ ...sheet, id: '', createdAt: '', updatedAt: '' }, BLANK_SHEET);
});

test('la fiche de référence correspond au fixture chargé par cardenveil-core', () => {
  assert.equal(serializeSheet(referenceSheet()), fixture('forge-created.rpsheet.json'));
});

test('niveau : entier si un nombre est saisi, texte sinon', () => {
  assert.equal(intOrText('3'), 3);
  assert.equal(intOrText(' 12 '), 12);
  assert.equal(intOrText(''), '');
  assert.equal(intOrText('3 (campagne)'), '3 (campagne)');
});

test('validation : types refusés par le core et clés inconnues signalées', () => {
  const sheet = structuredClone(BLANK_SHEET);
  sheet.stats.force = 'douze';
  sheet.skills.athletisme.trained = 'oui';
  sheet.diceColor = '#fff';
  const issues = validateSheet(sheet);
  assert.deepEqual(issues.filter(issue => issue.severity === 'error').map(issue => issue.path), ['stats.force', 'skills.athletisme.trained']);
  assert.deepEqual(issues.filter(issue => issue.severity === 'warning').map(issue => issue.path), ['diceColor']);
  assert.match(issues[0].message, /nombre entier attendu, le texte « douze » reçu/);
});

test('import : JSON invalide et fichier qui n\'est pas une fiche', () => {
  assert.match(parseImport('{ oups', 'a.json').errors[0], /n'est pas un JSON valide/);
  assert.match(parseImport('{"name":"x"}', 'b.json').errors[0], /n'est pas une fiche de personnage rpsheet/);
  const refused = parseImport(JSON.stringify({ ...BLANK_SHEET, stats: { ...BLANK_SHEET.stats, force: 'douze' } }), 'c.json');
  assert.equal(refused.sheets.length, 0);
  assert.match(refused.errors[0], /structure invalide/);
});

test('import → export → import sans perte, y compris les clés inconnues', () => {
  for (const name of readdirSync(FIXTURES).filter(file => file.endsWith('.json'))) {
    const text = fixture(name);
    const first = parseImport(text, name);
    assert.deepEqual(first.errors, [], name);
    for (const { sheet } of first.sheets) {
      const again = parseImport(serializeSheet(sheet), name).sheets[0].sheet;
      assert.deepEqual(again, sheet, name);
    }
  }
  const custom = { ...referenceSheet(), outilExterne: { couleur: 'or' } };
  custom.identity.surnom = 'la Lame';
  const result = parseImport(JSON.stringify(custom), 'custom.json');
  assert.deepEqual(result.sheets[0].sheet, custom);
  assert.deepEqual(result.sheets[0].issues.map(issue => issue.path), ['identity.surnom', 'outilExterne']);
  assert.deepEqual(parseImport(serializeSheet(result.sheets[0].sheet)).sheets[0].sheet, custom);
});

test('import : une fiche partielle est complétée sans rien perdre', () => {
  const partial = { identity: { nom: 'Brin' }, stats: { force: 10, agilite: 14, esprit: 16, social: 12 }, notes: 'à finir' };
  const [{ sheet }] = parseImport(JSON.stringify(partial)).sheets;
  assert.equal(sheet.identity.nom, 'Brin');
  assert.equal(sheet.identity.race, '');
  assert.equal(sheet.notes, 'à finir');
  assert.deepEqual(sheet.skills, BLANK_SHEET.skills);
  assert.deepEqual(withDefaults(sheet), sheet);
});

test('import : les clés du catalogue du site sont retirées et signalées', () => {
  const entry = { ...referenceSheet(), catalog: { difficulty: 3 }, pageUrl: '/personnages/x/', printUrl: '', download: '' };
  const [{ sheet, notices }] = parseImport(JSON.stringify([entry]), 'characters.json').sheets;
  assert.deepEqual(sheet, referenceSheet());
  assert.match(notices[0], /catalog, download, printUrl, pageUrl/);
});

test('statuts : validation, retour en brouillon, duplication, modification interdite si validé', () => {
  const draft = records.createRecord({ now: NOW, random: seeded() });
  assert.equal(draft.status, 'draft');
  assert.equal(draft.mode, 'aventure');
  const valid = records.validate(draft, NOW);
  assert.equal(valid.status, 'validated');
  assert.equal(valid.validatedAt, NOW);
  assert.throws(() => records.editSheet(valid, sheet => { sheet.identity.nom = 'x'; }), /repasser en brouillon/);
  assert.equal(records.reopen(valid, NOW).status, 'draft');
  const named = records.rename(draft, 'Aldra', NOW);
  const copy = records.duplicate(records.validate(named, NOW), { now: NOW });
  assert.equal(copy.status, 'draft');
  assert.notEqual(copy.id, named.id);
  assert.equal(copy.sheet.identity.nom, 'Aldra (copie)');
  assert.notEqual(copy.sheet.id, named.sheet.id);
  assert.equal(copy.origin.from, named.id);
  assert.equal('status' in copy.sheet, false, 'le statut ne doit jamais entrer dans la fiche');
});

test('résumé : aucune information inventée pour les champs vides', () => {
  const summary = records.summarize(records.createRecord({ now: NOW, random: seeded() }));
  assert.deepEqual(Object.keys(summary).sort(), ['id', 'kind', 'status', 'updatedAt', 'validatedAt']);
  const named = records.summarize(records.editSheet(records.createRecord({ now: NOW }), sheet => {
    sheet.identity.nom = 'Aldra'; sheet.identity.niveau = 0; sheet.totem.nom = 'Miroir';
  }, NOW));
  assert.equal(named.level, '0');
  assert.equal(named.totem, 'Miroir');
  assert.equal(named.race, undefined);
});

test('export : nom de fichier dérivé du nom du personnage', () => {
  assert.equal(exportFileName(referenceSheet()), 'aldra-venn.rpsheet.json');
  assert.match(exportFileName(createSheet({ random: seeded() })), /^personnage-[a-z0-9]{6}\.rpsheet\.json$/);
});

test('migration des enregistrements stockés', () => {
  const record = records.createRecord({ now: NOW });
  assert.deepEqual(records.migrateRecord(record), record);
  assert.equal(records.migrateRecord({ ...record, recordVersion: 99 }).readOnly, true);
  const { mode, ...old } = record;
  assert.equal(records.migrateRecord(old).mode, 'aventure');
  assert.equal(records.migrateRecord({ id: 'x' }), null);
});

test('dépôt mémoire : interface complète', async () => {
  const repository = createMemoryRepository();
  const record = records.createRecord({ now: NOW });
  await repository.put(record);
  assert.deepEqual(await repository.get(record.id), record);
  assert.equal((await repository.list()).length, 1);
  await repository.remove(record.id);
  assert.equal(await repository.get(record.id), null);
});

test('fiches du site : lecture seule tant que la modification n’est pas autorisée', () => {
  const site = records.newRecord(createSheet(), { origin: { type: 'site', key: 'character:x' } });
  const mine = records.newRecord(createSheet());
  assert.equal(records.isExisting(site), true);
  assert.equal(records.isEditable(site, false), false);
  assert.equal(records.isEditable(site, true), true);
  assert.equal(records.isEditable(mine, false), true);
  assert.equal(records.isEditable(records.validate(site), true), false);
});

test('tous les PJ publiés du catalogue sont chargeables dans la Forge', () => {
  const url = new URL('../../public/data/characters.json', import.meta.url);
  let text;
  try { text = readFileSync(url, 'utf8'); } catch { return; } // site pas encore construit
  const { sheets, errors } = parseImport(text, 'characters.json');
  assert.deepEqual(errors, []);
  assert.equal(sheets.length, JSON.parse(text).length);
});
