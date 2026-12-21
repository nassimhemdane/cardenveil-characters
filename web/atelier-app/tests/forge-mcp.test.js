// Serveur MCP de la Forge (connecteur ChatGPT) et boîte d'envoi, avec une base en mémoire.
// Le module de règles functions/_lib/forge-core.js est généré par « npm run build:mcp » (pretest).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleMcp, TOOLS } from '../../../functions/_lib/mcp.js';
import { memoryInbox, ownerOf } from '../../../functions/_lib/inbox.js';
import { handle as inboxApi } from '../../../functions/api/forge-inbox.js';

const KEY = 'a'.repeat(64);
const ORIGIN = 'https://forge.test';
const publicRoot = new URL('../../public/', import.meta.url);
const assets = async path => {
  try { return JSON.parse(readFileSync(new URL('.' + path, publicRoot), 'utf8')); } catch { return null; }
};

async function setup() {
  const inbox = memoryInbox();
  const deps = { assets, inbox, owner: await ownerOf(KEY), origin: ORIGIN };
  let next = 1;
  const rpc = async (method, params) => {
    const response = await handleMcp(new Request(`${ORIGIN}/api/mcp/${KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: next++, method, params }) }), deps);
    return response.json();
  };
  const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
  const api = (path, init = {}) => inboxApi(new Request(ORIGIN + path, init), inbox).then(async response => ({ status: response.status, body: await response.json() }));
  return { inbox, rpc, call, api };
}

test('MCP : initialisation, liste des outils et notifications', async () => {
  const { rpc } = await setup();
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.ok(init.result.capabilities.tools);
  assert.match(init.result.instructions, /envoyer_vers_forge/);
  const tools = await rpc('tools/list', {});
  assert.deepEqual(tools.result.tools.map(tool => tool.name), TOOLS.map(tool => tool.name));
  const notification = await handleMcp(new Request(`${ORIGIN}/api/mcp/${KEY}`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }), {});
  assert.equal(notification.status, 202);
  assert.equal((await handleMcp(new Request(`${ORIGIN}/api/mcp/${KEY}`), {})).status, 405);
  assert.equal((await rpc('inconnue', {})).error.code, -32601);
});

test('MCP : envoyer un personnage, calculs appliqués, récupération par le lien', async () => {
  const { call, api } = await setup();
  const fiche = {
    identity: { nom: 'Essai MCP', race: 'Demi Elf' },
    stats: { force: 14, agilite: 18, esprit: 14, social: 6 },
    capacities: [{ name: 'Survol', usage: 'Bonus Action', incantation: 'Agilité', cost: { color: 'spade', base: 12 } }],
  };
  const checked = await call('verifier_fiche', { fiche });
  assert.equal(checked.structuredContent.valide, true);
  assert.equal(checked.structuredContent.fiche.derived.pvMax, 130);
  const sent = await call('envoyer_vers_forge', { fiche });
  assert.equal(sent.isError, undefined);
  const { lien } = sent.structuredContent;
  assert.match(lien, /^https:\/\/forge\.test\/forge\/#recevoir=[a-f0-9]{32}$/);
  const id = lien.split('=')[1];
  // La Forge liste la fiche avec la clé, et le lien seul suffit pour la lire puis la retirer.
  const pending = await api('/api/forge-inbox', { headers: { Authorization: `Bearer ${KEY}` } });
  assert.deepEqual(pending.body.toForge.map(row => row.id), [id]);
  const received = await api(`/api/forge-inbox?id=${id}`);
  assert.equal(received.body.sheet.capacities[0].cost.total, 4);
  assert.equal(received.body.sheet.derived.pvMax, 130);
  assert.equal((await api(`/api/forge-inbox?id=${id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await api(`/api/forge-inbox?id=${id}`)).status, 404);
});

test('MCP : fiche invalide refusée sans rien déposer', async () => {
  const { call, inbox } = await setup();
  const refused = await call('envoyer_vers_forge', { fiche: { nom: 'pas une fiche' } });
  assert.equal(refused.isError, true);
  assert.equal(inbox.rows.size, 0);
  const checked = await call('verifier_fiche', { fiche: [{}, {}] });
  assert.equal(checked.structuredContent.valide, false);
});

test('MCP : PNJ complété selon son tier', async () => {
  const { call } = await setup();
  const sent = await call('envoyer_vers_forge', { fiche: { templateId: 'cardenveil-npc', identity: { nom: 'Loup gris', tier: 2, niveau: 3 }, stats: { force: 12, agilite: 14, esprit: 8, social: 6 } } });
  assert.equal(sent.structuredContent.type, 'PNJ');
  assert.ok(sent.structuredContent.calculsAppliques.some(line => line.startsWith('Réactions')));
});

test('MCP : référence, personnages et PNJ publiés', async () => {
  const { call } = await setup();
  const rules = await call('reference_cardenveil', { sujet: 'personnage' });
  assert.ok(rules.structuredContent.regles.some(line => /60 \+ 5 × Force/.test(line)));
  assert.equal((await call('reference_cardenveil', { sujet: 'nimporte' })).isError, true);
  const characters = (await call('chercher_personnages', {})).structuredContent.resultats;
  if (!characters.length) return; // site pas encore construit
  const sheet = (await call('lire_personnage', { id: characters[0].id })).structuredContent;
  assert.equal(sheet.catalog, undefined);
  const wolves = (await call('chercher_creatures', { tier: 2 })).structuredContent.resultats;
  assert.ok(wolves.every(item => item.tier === 2));
  if (wolves.length) assert.equal((await call('lire_creature', { id: wolves[0].id })).structuredContent.templateId, 'cardenveil-npc');
  assert.equal((await call('lire_creature', { id: '../secret' })).isError, true);
});

test('Boîte d\'envoi : la Forge envoie une fiche à ChatGPT, visible seulement avec la clé', async () => {
  const { call, api } = await setup();
  const auth = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const posted = await api('/api/forge-inbox', { method: 'POST', headers: auth, body: JSON.stringify({ kind: 'character', sheet: { identity: { nom: 'Depuis la Forge' }, stats: {} } }) });
  assert.equal(posted.status, 200);
  const listed = (await call('fiches_de_la_forge')).structuredContent.resultats;
  assert.deepEqual(listed.map(row => row.nom), ['Depuis la Forge']);
  const read = (await call('lire_fiche_de_la_forge', { id: posted.body.id })).structuredContent;
  assert.equal(read.fiche.identity.nom, 'Depuis la Forge');
  // Sans la clé, le lien d'une fiche destinée à ChatGPT ne s'ouvre pas.
  assert.equal((await api(`/api/forge-inbox?id=${posted.body.id}`)).status, 404);
  assert.equal((await api('/api/forge-inbox')).status, 401);
  assert.equal((await api('/api/forge-inbox', { method: 'POST', headers: { ...auth, Origin: 'https://ailleurs.test' }, body: '{}' })).status, 403);
});

test('Cloudflare confie bien le connecteur et la boîte d\'envoi aux fonctions', () => {
  const routes = JSON.parse(readFileSync(new URL('_routes.json', publicRoot), 'utf8'));
  assert.ok(routes.include.includes('/api/forge-inbox'));
  assert.ok(routes.include.includes('/api/mcp/*'));
});

test('MCP : PNJ équilibré sur le profil abstrait, valeur des dégâts écrite', async () => {
  const { call } = await setup();
  const fiche = {
    templateId: 'cardenveil-npc', identity: { nom: 'Wyverne', tier: 4, niveau: 12 },
    stats: { force: 16, agilite: 14, esprit: 12, social: 15 }, resources: { actions: 2, bonusActions: 1, reactions: 1 },
    abstract: { equivalentPj: 3, budgetVitalite: 400, budgetOffensif: { action: 10, bonusAction: 6, reaction: 8 } },
    capacities: [
      { name: 'Souffle', code: 'R2', usage: 'Action', nature: 'degats', description: 'Cône de 6 m.' },
      { name: 'Cri paralysant', code: 'N3', usage: 'Action', description: 'Les cibles sont paralysées 1 round.' },
    ],
  };
  const sent = (await call('envoyer_vers_forge', { fiche })).structuredContent;
  assert.equal(sent.equilibrage.pv.pvMax, 400);
  const [breath, cry] = sent.equilibrage.capacites;
  assert.deepEqual([breath.nature, breath.natureDeduite, breath.valeur, breath.mode], ['degats', false, 13, 'VB']);
  assert.deepEqual([cry.nature, cry.natureDeduite, cry.valeur], ['hard-cc', true, null]);
  const raw = (await call('verifier_fiche', { fiche, equilibrer: false })).structuredContent;
  assert.equal((raw.fiche.capacities[0].damage ?? []).length, 0);
  assert.equal((await call('reference_cardenveil', { sujet: 'equilibrage' })).structuredContent.natures.length, 6);
});
