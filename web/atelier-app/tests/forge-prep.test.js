// Préparation pour le site : archiveur d'images, assistant Gemini (résumé, annotation), étape 2 des pictogrammes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unzlibSync } from 'fflate';
import { archivePixels, encodeIndexedPng, medianCut, thumbnailSize } from '../src/forge/model/imageArchive.js';
import { createModel, hungarian, mapCharacter, mappingEntry, loadModel } from '../src/forge/pictos/model.js';
import { STEPS, publishAlerts, publishExtras, signatures, stepState, unpublishedExtras } from '../src/forge/store/prep.js';
import { annotationInput, annotationRequest, handle as aiApi, normalizeAnnotation, normalizeMetadata } from '../../../functions/api/forge-ai.js';
import { cleanPictos, handle as publishApi } from '../../../functions/api/publish.js';
import DATA from '../../../functions/_lib/forge-ai-data.js';

test('archiveur : réduction comme PIL thumbnail, palette de 128 couleurs, PNG indexé valide', () => {
  assert.deepEqual(thumbnailSize(1024, 512, 512), { width: 512, height: 256 });
  assert.deepEqual(thumbnailSize(300, 200, 384), { width: 300, height: 200 });
  const width = 64, height = 48, rgba = new Uint8Array(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) rgba.set([pixel % 256, (pixel * 7) % 256, (pixel * 13) % 256, 255], pixel * 4);
  const rgb = new Uint8Array(width * height * 3);
  for (let pixel = 0; pixel < width * height; pixel += 1) rgb.set(rgba.subarray(pixel * 4, pixel * 4 + 3), pixel * 3);
  assert.equal(medianCut(rgb, 128).length, 128);
  const png = archivePixels(rgba, width, height);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(png.buffer, png.byteOffset);
  assert.equal(view.getUint32(16), width);
  assert.equal(view.getUint32(20), height);
  assert.equal(png[25], 6, 'PNG couleurs vraies RGBA, sans perte');
  const small = encodeIndexedPng(new Uint8Array([0, 1, 1, 0]), 2, 2, [[0, 0, 0], [255, 255, 255]]);
  const idat = small.indexOf(0x49, 33); // « I » de IDAT après IHDR et PLTE
  const length = new DataView(small.buffer).getUint32(idat - 4);
  assert.deepEqual([...unzlibSync(small.subarray(idat + 4, idat + 4 + length))], [0, 0, 1, 0, 1, 0]);
});

// Modèle réduit : 2 concepts × 4 icônes (score × 1000), même format que /pictos/model/.
const tinyModel = () => createModel({
  model: 'picto_model/test', scale: 1000, topk: 3, roleWeights: { primary: 1, secondary: 0.35, contextual: 0.1 },
  concepts: ['element.fire', 'element.ice'], icons: ['a/fire', 'a/flame', 'a/ice', 'a/snow'], penalty: [0, 0, 0, 0],
  badgeConvention: { 'marker.target.self': 'user' },
}, new Int16Array([5000, 4000, 0, 0, 0, 0, 5000, 4500]));

test('étape 2 : combinaison des concepts et affectation sans doublon, comme picto_model', () => {
  assert.deepEqual(hungarian([[1, 2], [1, 3]]), [1, 0]);
  const annotation = { items: [
    { ability_id: 'x:capacity:1', card_suit: 'heart', themes: [{ concept: 'element.fire', role: 'primary' }] },
    { ability_id: 'x:capacity:2', themes: [{ concept: 'element.fire', role: 'primary' }, { concept: 'marker.target.self', role: 'secondary' }] },
    { ability_id: 'x:capacity:3', themes: [{ concept: 'element.ice', role: 'primary' }] },
    { ability_id: 'x:totem:1', themes: [{ concept: 'marker.target.self', role: 'secondary' }] },
  ] };
  const result = mapCharacter(tinyModel(), annotation);
  assert.deepEqual(result.items.map(item => item.icon), ['a/fire', 'a/flame', 'a/ice', null]);
  assert.equal(result.items[1].badge, 'user');
  assert.deepEqual(mappingEntry('Boule de feu', result.items[0]), {
    name: 'Boule de feu', icon: '/pictos/bank/a--fire.svg', badge: null, credit: 'fire — a, game-icons.net (CC BY 3.0)',
  });
  const credited = tinyModel();
  credited.index.credits = { 'a/fire': 'Flamme — A (CC0 1.0)' };
  assert.equal(mappingEntry('Boule de feu', mapCharacter(credited, annotation).items[0]).credit, 'Flamme — A (CC0 1.0)');
});

const sheet = () => ({
  identity: { nom: 'Test' }, portrait: '/assets/test/portrait.png',
  capacities: [{ name: 'Flamme', description: 'Brûle.', value: { main: '2d6', bonus: '' }, cost: { color: 'heart' }, image: '' }],
  totem: { nom: 'Totem', description: 'Protège.', image: '' },
});

test('préparation : état fait, à refaire et alertes de publication', () => {
  const record = { sheet: sheet(), prep: {} };
  assert.equal(stepState(record, STEPS.PICTOS), 'todo');
  assert.equal(publishAlerts(record, 'add').length, 3);
  record.prep.pictos = { signature: signatures.pictos(record.sheet), mapping: { 1: { icon: '/pictos/bank/a--b.svg' } } };
  record.prep.metadata = { signature: signatures.metadata(record.sheet), value: { difficulty: 2 } };
  assert.equal(stepState(record, STEPS.PICTOS), 'done');
  assert.deepEqual(Object.keys(publishExtras(record)).sort(), ['metadata', 'pictos']);
  assert.deepEqual(unpublishedExtras(record), ['metadata', 'pictos']);
  record.sheet.capacities[0].description = 'Brûle fort.';
  assert.equal(stepState(record, STEPS.PICTOS), 'stale');
  assert.equal(stepState(record, STEPS.METADATA), 'stale');
  assert.match(publishAlerts(record, 'overwrite').join(' '), /à refaire/);
  assert.deepEqual(publishExtras(record), {});
  assert.equal(stepState({ sheet: { identity: {}, capacities: [] } }, STEPS.IMAGES), 'none');
});

test('assistant : entrées, annotation contrôlée et résumé borné', () => {
  const input = annotationInput(sheet(), 'test');
  assert.deepEqual(input.items.map(item => [item.ability_id, item.card_suit, item.value]), [['test:capacity:1', 'heart', '2d6'], ['test:totem:1', null, undefined]]);
  const concept = DATA.concepts.find(id => !id.startsWith('marker.') && !id.endsWith('.physical'));
  const marker = DATA.markers.find(id => id.split('.').length === 3);
  const { annotation, warnings } = normalizeAnnotation({ items: [
    { ability_id: 'test:capacity:1', families: ['offense', 'inconnue'], damage_type: 'fire', themes: [
      { concept: marker, role: 'primary', confidence: 'explicit' }, { concept: 'icone.inventee', role: 'primary' }, { concept, role: 'secondary', confidence: 'x' },
    ] },
  ] }, input);
  assert.equal(annotation.contract, 'cardenveil-picto/1.0');
  assert.deepEqual(annotation.items[0].themes, [{ concept: marker, role: 'secondary', confidence: 'explicit' }, { concept, role: 'primary', confidence: 'inferred' }]);
  assert.deepEqual(annotation.items[0].families, ['offense']);
  assert.equal(annotation.items[1].themes.length, 0);
  assert.equal(warnings.length, 1);
  assert.deepEqual(normalizeMetadata({ loreSummary: ' Un\nhéros. ', difficulty: 2.3, class: ['Mage', 'Pirate'] }), {
    loreSummary: 'Un héros.', gameplaySummary: '', difficulty: null, creator: '', class: ['Mage'],
  });
});

test('pictogrammes : table d’une autre version relue sans cache, puis message clair', async () => {
  const index = { concepts: ['a', 'b'], icons: ['x/1'], tableHash: 'abc' }, calls = [];
  const site = sizes => async (url, { cache }) => {
    calls.push(`${url} ${cache}`);
    return url.includes('index.json') ? Response.json(index) : new Response(new Uint8Array(sizes.shift()));
  };
  await assert.rejects(loadModel(site([2, 2]), '/m/'), /mise à jour/);
  calls.length = 0;
  const model = await loadModel(site([2, 4]), '/m/');
  assert.equal(model.table.length, 2);
  assert.deepEqual(calls, ['/m/index.json no-cache', '/m/table.bin?v=abc no-cache', '/m/index.json reload', '/m/table.bin?v=abc reload']);
});

test('assistant : la requête d’annotation montre des capacités proches déjà annotées', () => {
  const input = { character: 'test', items: [{ ability_id: 'test:capacity:1', name: 'Lance de givre', description: 'Projette un javelot de glace.' }] };
  const shown = keep => annotationRequest(input, keep).user.split('\n').filter(line => line.startsWith('{"name"')).map(line => JSON.parse(line));
  const examples = shown();
  assert.equal(examples.length, 8);
  assert.ok(examples.some(example => /glace|givre|gel|glac/i.test(example.name + example.description)));
  assert.ok(examples.every(example => example.themes.some(theme => theme.role === 'primary')));
  assert.equal(shown(() => false).length, 0);
  const unknown = { character: 'test', items: [{ ability_id: 'test:capacity:1', name: 'Zzyx', description: '' }] };
  assert.ok(annotationRequest(unknown).user.startsWith('Capacités à annoter'));
});

const ENV = { FORGE_PUBLISH_PASSWORD: 'secret', GITHUB_TOKEN: 'token', GITHUB_REPO: 'owner/repo', GEMINI_API_KEY: 'k', GEMINI_FREE_TIER_CONFIRMED: '1' };
const post = (path, body, password = 'secret') => new Request('https://site.test' + path, {
  method: 'POST', headers: { Authorization: `Bearer ${password}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('/api/forge-ai : mot de passe, appel Gemini et résumé normalisé', async () => {
  let sent;
  const gemini = async (url, init) => {
    sent = { url, body: JSON.parse(init.body) };
    const text = JSON.stringify({ loreSummary: 'Un test.', gameplaySummary: 'Il brûle.', difficulty: 1.5, creator: '', class: ['Mage'] });
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }));
  };
  await assert.rejects(aiApi(post('/api/forge-ai', { task: 'metadata', sheet: sheet() }, 'faux'), ENV, gemini), /incorrect/);
  const result = await (await aiApi(post('/api/forge-ai', { task: 'metadata', sheet: sheet() }), ENV, gemini)).json();
  assert.equal(result.metadata.difficulty, 1.5);
  assert.ok(result.vocabulary.includes('Mage'));
  assert.match(sent.url, /gemini-3\.1-flash-lite:generateContent$/);
  assert.ok(!sent.body.contents[0].parts[0].text.includes('portrait.png'), 'images retirées');
  assert.deepEqual(await (await aiApi(new Request('https://site.test/api/forge-ai'), {}, gemini)).json(), { configured: false });
});

test('/api/publish : résumé et pictogrammes écrits dans le même commit', async () => {
  const files = {
    'web/catalog-metadata.json': { classVocabulary: ['Mage'], characters: { old: { difficulty: 1 } } },
    'web/public/pictos/mapping.json': { model: 'm', characters: { old: { 1: {} } } },
  };
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = url.replace('https://api.github.com/repos/owner/repo', '');
    calls.push({ path, body: init.body });
    const json = value => new Response(JSON.stringify(value));
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'c'.repeat(40) } });
    if (path.startsWith('/git/commits/')) return json({ sha: 'c'.repeat(40), tree: { sha: 't' } });
    if (path.startsWith('/contents/Final/')) return new Response('{}', { status: 404 });
    const file = Object.keys(files).find(name => path.startsWith(`/contents/${name}`));
    if (file) return json({ content: Buffer.from(JSON.stringify(files[file])).toString('base64') });
    return json({ sha: 'e'.repeat(40) });
  };
  const pictos = { 1: { name: 'Flamme', icon: '/pictos/bank/lorc--flame-spin.svg', badge: '/pictos/badges/user.svg', credit: 'flame spin — lorc' } };
  const items = [{ id: 'test', mode: 'add', name: 'Test', blob: 'b'.repeat(40), pictos,
    metadata: { loreSummary: 'Un test.', gameplaySummary: '', difficulty: 1.5, creator: '', class: ['Mage'] } }];
  await publishApi(post('/api/publish', { items }), ENV, fetchImpl);
  const tree = JSON.parse(calls.find(call => call.path === '/git/trees').body).tree;
  assert.deepEqual(tree.map(entry => entry.path), ['Final/test.zip', 'web/catalog-metadata.json', 'web/public/pictos/mapping.json']);
  const metadata = JSON.parse(tree[1].content);
  assert.equal(metadata.characters.test.difficulty, 1.5);
  assert.equal(metadata.characters.old.difficulty, 1);
  assert.deepEqual(JSON.parse(tree[2].content).characters.test, pictos);
  assert.throws(() => cleanPictos({ 1: { icon: 'https://ailleurs/x.svg' } }), /invalide/);
  await assert.rejects(publishApi(post('/api/publish', { items: [{ ...items[0], metadata: { class: ['Pirate'] } }] }), ENV, fetchImpl), /Classe inconnue/);
});

// Capacité depuis un texte : formalisme de l'ontologie V0.4 vérifié sans modèle, puis capacité de fiche.
import ABILITY from '../../../functions/_lib/forge-ability-data.js';
import { abilityErrors, completeAbility, schemaErrors } from '../../../functions/_lib/ability-validate.js';
import { capacityFromRender, characterContext, usageFromFormal } from '../../../functions/api/forge-ai.js';
import { activationLine, programLines } from '../src/forge/model/formalReading.js';

test('ontologie : exemples valides, termes et formes inconnus rejetés avec un chemin précis', () => {
  for (const example of ABILITY.examples) assert.deepEqual(abilityErrors(completeAbility(example.formal), ABILITY), []);
  const formal = structuredClone(ABILITY.examples[0].formal);
  formal.program.body.failure.steps[1].mode = 'yeet';
  delete formal.program.body.success.damage_type;
  assert.deepEqual(abilityErrors(completeAbility(formal), ABILITY), [
    '$.program.body.success : champ obligatoire manquant : damage_type',
    '$.program.body.failure.steps[1].mode : valeur "yeet" hors vocabulaire',
  ]);
  const unknown = structuredClone(ABILITY.examples[0].formal);
  unknown.program.body.failure.steps[2].state.term.id = 'radiation';
  assert.deepEqual(abilityErrors(completeAbility(unknown), ABILITY), ['terme inconnu du profil cardenveil : state.radiation']);
  assert.equal(completeAbility({ ...formal, unresolved: ['clause'] }).status, 'partial');
  assert.ok(schemaErrors(ABILITY.schema, { version: '0.3.0' }).some(error => /manquant/.test(error.message)));
});

test('capacité de fiche : utilisation lue dans le formel, champs bornés, lecture formelle', () => {
  const [wave, thorns] = ABILITY.examples.map(example => completeAbility(example.formal));
  assert.equal(usageFromFormal(wave), 'Action');
  assert.equal(usageFromFormal({ activation: { ...wave.activation, concentration: true } }), 'Action / Concentration');
  assert.equal(usageFromFormal(thorns), 'Réaction');
  assert.deepEqual(capacityFromRender({ name: ' Vague ', usage: 'Danse', color: 'violet', incantation: 'Charisme', value: {}, save: '' }), {
    name: 'Vague', description: '', value: { main: 'X', bonus: '' }, usage: 'Action', incantation: 'Esprit', save: 'X', color: 'spade',
  });
  assert.match(activationLine(thorns), /Réaction · déclencheur/);
  const lines = programLines(wave.program).map(line => line.text);
  assert.ok(lines[0].startsWith('Pour chaque : créatures ennemies dans cône longueur 6 m'));
  assert.ok(lines.includes('Jet de sauvegarde d’Athlétisme'));
});

test('/api/forge-ai ability : traduction, une réparation, puis rédaction à partir du formel', async () => {
  const valid = ABILITY.examples[0].formal;
  const invalid = { ...valid, program: { ...valid.program, body: { ...valid.program.body, success: { kind: 'effect', id: 'n3', operation: 'damage', target: { kind: 'current' } } } } };
  const answers = [invalid, valid, { name: 'Vague de sang', description: 'Projetez une vague…', usage: 'Bonus action', color: 'club', incantation: 'Esprit', value: { main: 'Dégâts de base', bonus: '' }, save: 'Athlétisme Moitié dégâts' }];
  const prompts = [];
  const gemini = async (url, init) => {
    prompts.push(JSON.parse(init.body));
    const text = JSON.stringify(answers.shift());
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }));
  };
  const result = await (await aiApi(post('/api/forge-ai', { task: 'ability', text: 'Une vague de sang…' }), ENV, gemini)).json();
  assert.equal(result.repaired, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ability.profile, 'cardenveil');
  assert.equal(result.capacity.usage, 'Action', 'utilisation imposée par le formel');
  assert.equal(result.capacity.color, 'club');
  assert.match(prompts[1].contents[0].parts[0].text, /damage_type/, 'les erreurs sont renvoyées pour la réparation');
  assert.match(prompts[2].contents[0].parts[0].text, /Forme formelle/);
  assert.ok(!prompts[0].generationConfig.responseJsonSchema, 'traduction en JSON libre, contrôlée ensuite');
  await assert.rejects(aiApi(post('/api/forge-ai', { task: 'ability', text: '' }), ENV, gemini), /Décrivez/);
});

test('/api/forge-ai ability (Totem) : même traduction, rédaction en nom + fonctionnement', async () => {
  const valid = ABILITY.examples[0].formal;
  const answers = [valid, { nom: ' Totem du Brasier ', description: 'Défaussez une carte de Carreaux…', usage: 'Action' }];
  const prompts = [];
  const gemini = async (url, init) => {
    prompts.push(JSON.parse(init.body));
    const text = JSON.stringify(answers.shift());
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }));
  };
  const sheet = {
    identity: { nom: 'Nyx', race: 'Elfe des bois' }, stats: { force: 14, agilite: 18, esprit: 14, social: 6 },
    narrative: { background: 'Assassin à contrats.' }, totem: { nom: 'Ailes noires', description: 'Bloquez une carte…' },
    capacities: [{ name: 'Pluie de plumes', description: 'Lancez des plumes…', usage: 'Action', value: { main: 'Dégâts de base' }, save: 'X' }],
  };
  const context = characterContext(sheet, 'capacity');
  assert.match(context, /Agilité 18 \(Mod 4\)/);
  assert.match(context, /TOTEM .*Ailes noires — Bloquez une carte/);
  assert.match(context, /- Pluie de plumes \(Action, valeur Dégâts de base\) : Lancez des plumes/);
  assert.match(context, /background : Assassin/);
  assert.match(characterContext(sheet, 'totem'), /Totem actuel/);
  const result = await (await aiApi(post('/api/forge-ai', { task: 'ability', target: 'totem', text: 'Je défausse une carte…', sheet }), ENV, gemini)).json();
  assert.deepEqual(result.totem, { nom: 'Totem du Brasier', description: 'Défaussez une carte de Carreaux…' });
  assert.equal(result.capacity, undefined);
  assert.equal(result.ability.id, 'forge:totem');
  assert.match(prompts[0].systemInstruction.parts[0].text, /# Totem/);
  assert.match(prompts[1].systemInstruction.parts[0].text, /TOTEM d'un personnage/);
  assert.match(prompts[0].contents[0].parts[0].text, /# Contexte du personnage[\s\S]*Pluie de plumes[\s\S]*# Totem à traduire/);
  assert.match(prompts[1].contents[0].parts[0].text, /Contexte du personnage[\s\S]*Ailes noires/);
  assert.deepEqual(Object.keys(prompts[1].generationConfig.responseJsonSchema.properties), ['nom', 'description']);
  await assert.rejects(aiApi(post('/api/forge-ai', { task: 'ability', target: 'totem', text: ' ' }), ENV, gemini), /Décrivez le Totem/);
});

test('fiche envoyée à Gemini : images embarquées retirées, chemins et texte conservés', async () => {
  const { stripEmbeddedImages: withoutImages } = await import('../src/forge/store/prep.js');
  const big = `data:image/png;base64,${'A'.repeat(900 * 1024)}`;
  const sheet = { identity: { nom: 'Nyx' }, portrait: big, totem: { nom: 'T', image: '/assets/nyx/totem.png' }, capacities: [{ name: 'C', image: big, description: 'texte' }] };
  const light = withoutImages(sheet);
  assert.deepEqual(light, { identity: { nom: 'Nyx' }, portrait: '', totem: { nom: 'T', image: '/assets/nyx/totem.png' }, capacities: [{ name: 'C', image: '', description: 'texte' }] });
  assert.ok(JSON.stringify(light).length < 1000);
  assert.equal(sheet.portrait, big, 'la fiche elle-même n\'est pas modifiée');
});

test('ChatGPT : fiche envoyée sans images embarquées, images remises au retour (par nom, puis par position)', async () => {
  const { restoreImages } = await import('../src/forge/store/chatgpt.js');
  const { stripEmbeddedImages } = await import('../src/forge/store/prep.js');
  const big = `data:image/png;base64,${'A'.repeat(1200 * 1024)}`;
  const original = { id: 'nyx', portrait: big, totem: { nom: 'T', image: 'data:image/png;base64,TT' },
    capacities: [{ name: 'A', image: 'data:image/png;base64,AA' }, { name: 'B', image: 'data:image/png;base64,BB' }] };
  const sent = stripEmbeddedImages(original);
  assert.ok(JSON.stringify(sent).length < 1000, 'sous la limite de 1 Mo de la boîte');
  // ChatGPT renomme le Totem, retire A, ajoute C et omet le portrait.
  const back = { id: 'nyx', totem: { nom: 'T2', image: '' }, capacities: [{ name: 'B', image: '' }, { name: 'C', image: '' }] };
  assert.deepEqual(restoreImages(back, original), {
    id: 'nyx', portrait: big, totem: { nom: 'T2', image: 'data:image/png;base64,TT' },
    capacities: [{ name: 'B', image: 'data:image/png;base64,BB' }, { name: 'C', image: '' }],
  });
  const replaced = restoreImages({ portrait: '/assets/x.png' }, { portrait: big });
  assert.equal(replaced.portrait, '/assets/x.png', 'une image choisie par ChatGPT est gardée');
});

// Créatures : mêmes étapes que les personnages, résumé et pictogrammes rangés à côté de la fiche native.
import { candidates } from '../src/forge/store/publish.js';
import { createNpc } from '../src/forge/model/npc.js';
import { createRecord } from '../src/forge/model/records.js';
import { publicId } from '../src/forge/store/prep.js';

const wolf = () => {
  const npc = createNpc({ name: 'Loup' });
  Object.assign(npc.identity, { tier: 2, niveau: 3 });
  npc.derived.pvMax = 60;
  npc.capacities = [{ name: 'Morsure', description: 'Mord.', usage: 'Action', cost: { color: 'red', total: 2 }, damage: [{ mode: 'DB', value: 2.5, damageType: 'perforant' }], save: { skill: 'athletisme', dc: 15, effectOnSuccess: 'Rien.' } }];
  return npc;
};

test('créature : entrées lisibles pour Gemini, empreinte insensible aux dégâts et au DC', () => {
  const [bite] = annotationInput(wolf(), 'loup').items;
  assert.equal(bite.value, '2.5 DB perforant');
  assert.equal(bite.save, 'athletisme — DC 15 — réussite : Rien.');
  const record = { ...createRecord({ kind: 'creature' }), sheet: wolf(), origin: { type: 'site', key: 'creature:loup' } };
  assert.equal(publicId(record), 'loup');
  record.prep = { pictos: { signature: signatures.pictos(record.sheet), mapping: {} } };
  record.sheet.capacities[0].save.dc = 18;
  record.sheet.capacities[0].damage[0].value = 4;
  assert.equal(stepState(record, STEPS.PICTOS), 'done');
  const [candidate] = candidates([{ ...record, origin: null }], new Map(), 'creature');
  assert.match(candidate.alerts.join(' '), /Résumé et difficulté non générés/);
});

test('créature : consigne propre au bestiaire, sans classe', async () => {
  let system;
  const gemini = async (url, init) => {
    system = JSON.parse(init.body).systemInstruction.parts[0].text;
    const text = JSON.stringify({ loreSummary: 'Un loup.', gameplaySummary: 'Il mord.', difficulty: 1, creator: '', class: ['Mage'] });
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }));
  };
  const result = await (await aiApi(post('/api/forge-ai', { task: 'metadata', sheet: wolf() }), ENV, gemini)).json();
  assert.match(system, /CRÉATURE jouée par le MJ/);
  assert.deepEqual([result.metadata.loreSummary, result.metadata.class, result.vocabulary], ['Un loup.', [], []]);
});

test('/api/publish : préparation d’une créature écrite à part, sans perdre celle déjà publiée', async () => {
  const pictos = { 1: { name: 'Morsure', icon: '/pictos/bank/lorc--fangs.svg', badge: null, credit: 'fangs — lorc' } };
  const metadata = { loreSummary: 'Un loup.', gameplaySummary: '', difficulty: 1, creator: '', class: [] };
  let tree;
  const fetchImpl = async (url, init = {}) => {
    const path = url.replace('https://api.github.com/repos/owner/repo', '');
    const json = value => new Response(JSON.stringify(value));
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'c'.repeat(40) } });
    if (path.startsWith('/git/commits/')) return json({ sha: 'c'.repeat(40), tree: { sha: 't' } });
    if (path.startsWith('/contents/web/bestiaire/preparation.json')) return json({ content: Buffer.from(JSON.stringify({ loup: { metadata }, ours: { metadata } })).toString('base64') });
    if (path.startsWith('/contents/')) return new Response('{}', { status: 404 });
    if (path === '/git/trees') tree = JSON.parse(init.body).tree;
    return json({ sha: 'e'.repeat(40) });
  };
  const item = { id: 'loup', mode: 'overwrite', name: 'Loup', npc: wolf() };
  await publishApi(post('/api/publish', { items: [{ ...item, pictos }] }), ENV, fetchImpl);
  assert.deepEqual(tree.map(entry => entry.path), ['web/bestiaire/forge/loup.json', 'web/bestiaire/preparation.json']);
  assert.deepEqual(JSON.parse(tree[1].content), { loup: { metadata, pictos }, ours: { metadata } });
  assert.ok(!tree[0].content.includes('/pictos/bank/'));
  await publishApi(post('/api/publish', { items: [item] }), ENV, fetchImpl);
  assert.equal(tree.length, 1, 'rien à préparer : le fichier n’est pas touché');
});
