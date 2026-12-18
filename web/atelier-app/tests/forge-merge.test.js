import test from 'node:test';
import assert from 'node:assert/strict';
import { BLANK_SHEET, validateSheet } from '../src/forge/model/sheet.js';
import { diffSheets, isEmptyValue, mergeImport, mergeSheets } from '../src/forge/model/merge.js';
import { parseImport } from '../src/forge/model/io.js';

function existing() {
  const sheet = structuredClone(BLANK_SHEET);
  Object.assign(sheet, { id: 'aldra-1', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', notes: '' });
  Object.assign(sheet.identity, { nom: 'Aldra', race: 'Demi-Elfe', yeux: 'Gris' });
  Object.assign(sheet.stats, { force: 14, agilite: 12, esprit: 16, social: 10 });
  sheet.narrative.background = 'Archiviste.';
  sheet.capacities = [{ name: 'Éclat' }];
  sheet.outilLocal = 'gardé';
  return sheet;
}
function imported() {
  const sheet = structuredClone(BLANK_SHEET);
  Object.assign(sheet, { id: 'autre-id', createdAt: '2025-01-01T00:00:00Z' });
  Object.assign(sheet.identity, { nom: 'Aldra Venn', race: '', cheveux: 'Noirs' });
  Object.assign(sheet.stats, { force: 10, agilite: 14, esprit: 16, social: 12 });
  sheet.narrative.objectif = 'Retrouver la bibliothèque.';
  sheet.narrative.background = '';
  sheet.capacities = [];
  sheet.weapons = [{ nom: 'Dague' }];
  sheet.extensionImportee = { x: 1 };
  return sheet;
}

test('champ vide : absent, null, texte vide ou balises vides, liste vide — mais pas 0 ni false', () => {
  for (const value of [undefined, null, '', '  ', '<p> </p>', []]) assert.equal(isEmptyValue(value), true, JSON.stringify(value));
  for (const value of [0, false, 'x', [1], {}]) assert.equal(isEmptyValue(value), false, JSON.stringify(value));
});

test('priorité au JSON : le JSON écrase, ce qu\'il laisse vide est conservé', () => {
  const { sheet } = mergeSheets(existing(), imported(), 'imported');
  assert.equal(sheet.identity.nom, 'Aldra Venn');
  assert.equal(sheet.identity.race, 'Demi-Elfe');          // vide dans le JSON → conservé
  assert.equal(sheet.identity.yeux, 'Gris');
  assert.equal(sheet.identity.cheveux, 'Noirs');
  assert.deepEqual(sheet.stats, { force: 10, agilite: 14, esprit: 16, social: 12 });
  assert.equal(sheet.narrative.background, 'Archiviste.');
  assert.equal(sheet.narrative.objectif, 'Retrouver la bibliothèque.');
  assert.deepEqual(sheet.capacities, [{ name: 'Éclat' }]);   // liste vide dans le JSON → conservée
  assert.deepEqual(sheet.weapons, [{ nom: 'Dague' }]);
  assert.equal(sheet.outilLocal, 'gardé');
  assert.deepEqual(sheet.extensionImportee, { x: 1 });
  assert.equal(sheet.id, 'aldra-1');                          // métadonnées du personnage existant
  assert.equal(sheet.createdAt, '2026-12-01T00:00:00Z');
});

test('remplacement complet : la fiche devient le JSON', () => {
  const source = imported();
  const { sheet } = mergeSheets(existing(), source, 'replace');
  assert.deepEqual(sheet, source);
  assert.equal('outilLocal' in sheet, false);
  assert.notEqual(sheet, source, 'le JSON importé ne doit pas être partagé');
});

test('priorité à l\'existant : seuls les champs vides sont complétés', () => {
  const { sheet } = mergeSheets(existing(), imported(), 'existing');
  assert.equal(sheet.identity.nom, 'Aldra');
  assert.equal(sheet.identity.cheveux, 'Noirs');               // vide → complété
  assert.deepEqual(sheet.stats, { force: 14, agilite: 12, esprit: 16, social: 10 });
  assert.equal(sheet.narrative.objectif, 'Retrouver la bibliothèque.');
  assert.deepEqual(sheet.weapons, [{ nom: 'Dague' }]);         // liste vide → complétée
  assert.deepEqual(sheet.capacities, [{ name: 'Éclat' }]);
  assert.deepEqual(sheet.extensionImportee, { x: 1 });
});

test('aperçu : chaque champ modifié, avec avant et après', () => {
  const { changes } = mergeSheets(existing(), imported(), 'existing');
  assert.deepEqual(changes.map(change => change.path).sort(), ['extensionImportee', 'identity.cheveux', 'narrative.objectif', 'weapons']);
  assert.deepEqual(changes.find(change => change.path === 'identity.cheveux'), { path: 'identity.cheveux', from: '', to: 'Noirs' });
  assert.deepEqual(diffSheets(existing(), existing()), []);
});

test('les arguments ne sont jamais modifiés et le résultat reste une fiche valide', () => {
  const before = existing();
  const source = imported();
  const snapshot = JSON.stringify([before, source]);
  for (const mode of ['imported', 'replace', 'existing']) {
    const { sheet } = mergeSheets(before, source, mode);
    assert.equal(validateSheet(sheet).filter(issue => issue.severity === 'error').length, 0, mode);
  }
  assert.equal(JSON.stringify([before, source]), snapshot);
  assert.throws(() => mergeSheets(before, source, 'autre'), /Mode d'import inconnu/);
});

test("JSON partiel : les valeurs par défaut ajoutées à l'import n'écrasent rien", () => {
  const sheet = existing();
  sheet.resources.tokens = { force: 3, agilite: 2, esprit: 4, social: 1 };
  sheet.skills.arcanes = { trained: true, bonus: 6 };
  const [candidate] = parseImport(JSON.stringify({ identity: { nom: 'Aldra Importée' }, stats: { force: 10, agilite: 14, esprit: 16, social: 12 } })).sheets;
  const { sheet: merged, changes } = mergeImport(sheet, candidate, 'imported');
  assert.deepEqual(merged.resources.tokens, { force: 3, agilite: 2, esprit: 4, social: 1 });
  assert.deepEqual(merged.skills.arcanes, { trained: true, bonus: 6 });
  assert.deepEqual(changes.map(change => change.path).sort(), ['identity.nom', 'stats.agilite', 'stats.force', 'stats.social']);
  const replaced = mergeImport(sheet, candidate, 'replace').sheet;
  assert.deepEqual(replaced.resources.tokens, { force: 0, agilite: 0, esprit: 0, social: 0 }, 'le remplacement donne une fiche complète');
  assert.equal(validateSheet(replaced).filter(issue => issue.severity === 'error').length, 0);
});
