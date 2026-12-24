// Publication sur le site depuis la Forge : choix des personnages, archives et fonction /api/publish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { buildArchive, buildCreature, candidates, changedSections, creatureMissing, publishedCreatures, publishedSheets } from '../src/forge/store/publish.js';
import { newRecord } from '../src/forge/model/records.js';
import { createNpc } from '../src/forge/model/npc.js';
import { createSheet } from '../src/forge/model/sheet.js';
import { handle } from '../../../functions/api/publish.js';

const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');

function siteCharacter() {
  const sheet = createSheet({ name: 'Gawain', now: '2026-01-01T00:00:00.000Z', random: () => 0.5 });
  sheet.id = 'gawain';
  sheet.portrait = '/assets/gawain/portrait.0123456789abcdef.png';
  sheet.capacities = [{ ...structuredClone(sheet.capacities?.[0] ?? {}), name: 'Rage', image: '/assets/gawain/capacity-1.0123456789abcdef.png' }];
  return { ...sheet, catalog: { difficulty: 4, class: ['Autre'] }, download: '/downloads/gawain.zip', pageUrl: '/personnages/gawain/', printUrl: '/print.html?character=gawain' };
}

test('les copies modifiées sont proposées à l\'écrasement, les nouveaux personnages à l\'ajout', () => {
  const site = siteCharacter();
  const published = publishedSheets([site]);
  const original = published.get('gawain').sheet;
  const origin = { type: 'site', key: 'character:gawain', url: '/data/characters.json' };
  const untouched = newRecord(original, { origin, now: '2026-01-01T00:00:00.000Z' });
  const modified = { ...newRecord(original, { origin, now: '2026-01-01T00:00:00.000Z' }), updatedAt: '2026-01-02T00:00:00.000Z' };
  modified.sheet = structuredClone(modified.sheet);
  modified.sheet.capacities[0].name = 'Rage démoniaque';
  modified.sheet.updatedAt = '2026-01-02T00:00:00.000Z';
  const fresh = newRecord(createSheet({ name: 'Élise Noir' }));
  const clash = newRecord(createSheet({ name: 'Gawain' }));
  const creature = newRecord({ identity: { nom: 'Loup' } }, { kind: 'creature' });

  const list = candidates([untouched, modified, fresh, clash, creature], published);
  assert.deepEqual(list.map(item => [item.mode, item.id, item.conflict]), [
    ['overwrite', 'gawain', false],
    ['add', 'elise-noir', false],
    ['add', 'gawain', true],
  ]);
  assert.deepEqual(list[0].changes, ['Capacités']);
  assert.deepEqual(changedSections(original, original), []);
});

test('l\'archive a le format du catalogue : fiche, images dans assets/<id>/ et metadata.json', async () => {
  const site = siteCharacter();
  const sheet = publishedSheets([site]).get('gawain').sheet;
  sheet.totem = { ...(sheet.totem ?? {}), nom: 'Démon', image: PNG };
  const fetched = [];
  const archive = await buildArchive({ ...sheet, catalog: { x: 1 } }, 'gawain', {
    catalog: site.catalog,
    fetchBytes: async url => { fetched.push(url); return new Uint8Array([1, 2, 3]); },
  });
  const files = unzipSync(archive);
  assert.deepEqual(Object.keys(files).sort(), [
    'assets/gawain/capacity-1.png', 'assets/gawain/portrait.png', 'assets/gawain/totem.png', 'gawain.rpsheet.json', 'metadata.json',
  ]);
  const saved = JSON.parse(strFromU8(files['gawain.rpsheet.json']));
  assert.equal(saved.id, 'gawain');
  assert.equal(saved.portrait, '/assets/gawain/portrait.png');
  assert.equal(saved.capacities[0].image, '/assets/gawain/capacity-1.png');
  assert.equal(saved.totem.image, '/assets/gawain/totem.png');
  assert.equal(strFromU8(files['assets/gawain/totem.png']), 'fake-png');
  assert.ok(!('catalog' in saved) && !('download' in saved));
  assert.deepEqual(JSON.parse(strFromU8(files['metadata.json'])), site.catalog);
  assert.deepEqual(fetched, ['/assets/gawain/portrait.0123456789abcdef.png', '/assets/gawain/capacity-1.0123456789abcdef.png']);
});

function fakeGitHub(existing = ['gawain']) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = url.replace('https://api.github.com/repos/owner/repo', '');
    calls.push({ method: init.method ?? 'GET', path, body: init.body });
    const json = value => new Response(JSON.stringify(value), { status: 200 });
    if (path === '/git/blobs') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'c'.repeat(40) } });
    if (path.startsWith('/git/commits/')) return json({ sha: 'c'.repeat(40), tree: { sha: 't'.repeat(40) } });
    if (path.startsWith('/contents/Final/')) {
      const id = path.match(/Final\/(.+)\.zip/)[1];
      return existing.includes(id) ? json({ sha: 'x' }) : new Response('{}', { status: 404 });
    }
    if (path.startsWith('/contents/web/bestiaire/forge/')) return existing.includes(path.match(/forge\/(.+)\.json/)[1]) ? json({ sha: 'x' }) : new Response('{}', { status: 404 });
    if (path === '/git/trees') return json({ sha: 'd'.repeat(40) });
    if (path === '/git/commits') return json({ sha: 'e'.repeat(40) });
    if (path === '/git/refs/heads/main') return json({});
    return new Response('{}', { status: 500 });
  };
  return { calls, fetchImpl };
}

const ENV = { FORGE_PUBLISH_PASSWORD: 'secret', GITHUB_TOKEN: 'token', GITHUB_REPO: 'owner/repo' };
const request = (path, { method = 'GET', password, body, origin } = {}) => new Request('https://site.test' + path, {
  method,
  headers: { ...(password ? { Authorization: `Bearer ${password}` } : {}), ...(origin ? { Origin: origin } : {}), 'Content-Type': 'application/json' },
  body,
});

test('/api/publish : configuration, mot de passe et origine', async () => {
  const { fetchImpl } = fakeGitHub();
  assert.deepEqual(await (await handle(request('/api/publish'), {}, fetchImpl)).json(), { configured: false });
  assert.deepEqual(await (await handle(request('/api/publish'), ENV, fetchImpl)).json(), { configured: true });
  await assert.rejects(handle(request('/api/publish', { password: 'faux' }), ENV, fetchImpl), /incorrect/);
  assert.deepEqual(await (await handle(request('/api/publish', { password: 'secret' }), ENV, fetchImpl)).json(), { configured: true, ok: true });
  const foreign = await handle(request('/api/publish', { method: 'POST', password: 'secret', origin: 'https://ailleurs.test', body: '{}' }), ENV, fetchImpl);
  assert.equal(foreign.status, 403);
});

test('/api/publish : archives transmises à GitHub puis un seul commit', async () => {
  const { calls, fetchImpl } = fakeGitHub();
  const blobBody = '{"encoding":"base64","content":"UEsDBA=="}';
  const blob = await (await handle(request('/api/publish?step=blob', { method: 'POST', password: 'secret', body: blobBody }), ENV, fetchImpl)).json();
  assert.equal(blob.sha, 'b'.repeat(40));
  assert.equal(new TextDecoder().decode(calls[0].body), blobBody);
  await assert.rejects(handle(request('/api/publish?step=blob', { method: 'POST', password: 'secret', body: '{"x":1}' }), ENV, fetchImpl), /invalide/);

  const items = [
    { id: 'gawain', mode: 'overwrite', blob: 'b'.repeat(40), name: 'Gawain' },
    { id: 'elise-noir', mode: 'add', blob: 'b'.repeat(40), name: 'Élise Noir' },
  ];
  const done = await (await handle(request('/api/publish', { method: 'POST', password: 'secret', body: JSON.stringify({ items }) }), ENV, fetchImpl)).json();
  assert.equal(done.commit, 'e'.repeat(40));
  assert.deepEqual(done.published, ['gawain', 'elise-noir']);
  const tree = JSON.parse(calls.find(call => call.path === '/git/trees').body);
  assert.deepEqual(tree.tree.map(entry => entry.path), ['Final/gawain.zip', 'Final/elise-noir.zip']);
  const commit = JSON.parse(calls.find(call => call.path === '/git/commits').body);
  assert.match(commit.message, /1 mis à jour, 1 ajouté/);
  assert.equal(JSON.parse(calls.at(-1).body).force, false);

  await assert.rejects(handle(request('/api/publish', { method: 'POST', password: 'secret', body: JSON.stringify({ items: [{ ...items[1], id: 'gawain' }] }) }), ENV, fetchImpl), /existe déjà/);
  await assert.rejects(handle(request('/api/publish', { method: 'POST', password: 'secret', body: JSON.stringify({ items: [{ ...items[0], id: '../x' }] }) }), ENV, fetchImpl), /invalide/);
});

function creature(name, changes = {}) {
  const npc = createNpc({ name });
  Object.assign(npc.identity, { tier: 2, niveau: 3 });
  npc.derived.pvMax = 60;
  return { ...npc, ...changes };
}

test('les créatures créées ou modifiées sont publiables dans le bestiaire', () => {
  const wolf = creature('Loup', { id: 'loup' });
  const published = publishedCreatures([wolf]);
  const origin = { type: 'site', key: 'creature:loup', url: '/data/bestiaire/all.json' };
  const modified = { ...newRecord(published.get('loup').sheet, { origin, kind: 'creature', now: '2026-01-01T00:00:00.000Z' }), updatedAt: '2026-01-02T00:00:00.000Z' };
  modified.sheet = structuredClone(modified.sheet);
  modified.sheet.derived.pvMax = 90;
  const fresh = newRecord(creature('Ogre des neiges'), { kind: 'creature' });
  const character = newRecord(createSheet({ name: 'Élise' }));
  const list = candidates([modified, fresh, character], published, 'creature');
  assert.deepEqual(list.map(item => [item.mode, item.id, item.changes]), [['overwrite', 'loup', ['Statistiques secondaires']], ['add', 'ogre-des-neiges', []]]);
  assert.deepEqual(creatureMissing(fresh.sheet), []);
  assert.deepEqual(creatureMissing(createNpc()), ['nom', 'tier', 'niveau', 'PV max']);
});

test('/api/publish : une créature est écrite dans le bestiaire avec son portrait', async () => {
  const { npc, portrait } = buildCreature(creature('Ogre', { portrait: PNG, capacities: [{ name: 'Coup', image: PNG }] }), 'ogre');
  assert.equal(new TextDecoder().decode(portrait.bytes), 'fake-png');
  assert.ok(!JSON.stringify(npc).includes('data:'));
  const { calls, fetchImpl } = fakeGitHub(['loup']);
  const send = items => handle(request('/api/publish', { method: 'POST', password: 'secret', body: JSON.stringify({ items }) }), ENV, fetchImpl);
  const item = { id: 'ogre', mode: 'add', name: 'Ogre', npc, portrait: { blob: 'b'.repeat(40), extension: 'png' } };
  assert.deepEqual((await (await send([item])).json()).published, ['ogre']);
  const { tree } = JSON.parse(calls.find(call => call.path === '/git/trees').body);
  assert.deepEqual(tree.map(entry => entry.path), ['web/bestiaire/forge/ogre.json', 'web/public/bestiaire-assets/forge/ogre.bbbbbbbbbb.png']);
  const saved = JSON.parse(tree[0].content);
  assert.equal(saved.id, 'ogre');
  assert.equal(saved.portrait, '/bestiaire-assets/forge/ogre.bbbbbbbbbb.png');
  assert.match(JSON.parse(calls.find(call => call.path === '/git/commits').body).message, /^feat\(bestiaire\)/);
  await assert.rejects(send([{ ...item, id: 'loup' }]), /existe déjà/);
  await assert.rejects(send([{ ...item, id: 'all' }]), /réservé/);
  await assert.rejects(send([{ ...item, npc: createNpc({ name: 'Vide' }) }]), /tier manquant/);
  await send([{ ...item, id: 'loup', mode: 'overwrite' }]);
});
