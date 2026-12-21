// Boîte d'envoi de la Forge (côté navigateur).
// GET ?id=<id>              fiche déposée par ChatGPT (le lien /forge/#recevoir=<id> suffit, sans clé)
// DELETE ?id=<id>           la retire après import (même règle)
// GET (Authorization)       fiches en attente pour cette clé : { toForge: [...], toChatgpt: [...] }
// POST (Authorization)      dépose une fiche de la Forge pour ChatGPT ; DELETE ?id= & Authorization la retire
import { ID_PATTERN, InboxError, KEY_PATTERN, d1Inbox, ownerOf } from '../_lib/inbox.js';

const reply = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function onRequest({ request, env }) {
  if (!env.INITIATIVE) return reply({ error: 'Base D1 INITIATIVE non configurée.' }, 503);
  try {
    return await handle(request, d1Inbox(env.INITIATIVE));
  } catch (error) {
    if (error instanceof InboxError) return reply({ error: error.message }, error.status);
    console.error('Boîte d\'envoi Forge', error);
    return reply({ error: 'Erreur de la boîte d\'envoi.' }, 500);
  }
}

export async function handle(request, inbox) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const key = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const owner = key && KEY_PATTERN.test(key) ? await ownerOf(key) : null;
  const foreign = request.headers.get('Origin') && request.headers.get('Origin') !== url.origin;
  if (request.method !== 'GET' && foreign) return reply({}, 403);

  if (id !== null) {
    if (!ID_PATTERN.test(id)) return reply({ error: 'Identifiant invalide.' }, 400);
    const row = await inbox.get(id);
    // Un lien de réception ouvre une fiche « to-forge » ; une fiche « to-chatgpt » n'est visible que par sa clé.
    const allowed = row && (row.direction === 'to-forge' || row.owner === owner);
    if (!allowed) return reply({ error: 'Fiche introuvable ou expirée.' }, 404);
    if (request.method === 'GET') return reply({ id: row.id, kind: row.kind, name: row.name, created: row.created, sheet: row.sheet });
    if (request.method === 'DELETE') { await inbox.remove(id); return reply({}); }
    return reply({}, 405);
  }

  if (!owner) return reply({ error: 'Clé Forge manquante.' }, 401);
  if (request.method === 'GET') {
    return reply({ toForge: await inbox.list(owner, 'to-forge'), toChatgpt: await inbox.list(owner, 'to-chatgpt') });
  }
  if (request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return reply({ error: 'JSON invalide.' }, 400); }
    const sheet = body?.sheet;
    if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet) || typeof sheet.identity !== 'object') return reply({ error: 'Fiche invalide.' }, 400);
    const kind = body.kind === 'creature' ? 'creature' : 'character';
    const stored = await inbox.put({ owner, direction: 'to-chatgpt', kind, name: sheet.identity?.nom || '', sheet });
    return reply(stored);
  }
  return reply({}, 405);
}
