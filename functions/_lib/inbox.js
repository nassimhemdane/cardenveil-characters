// Boîte d'envoi Forge ⇄ ChatGPT, dans la base D1 déjà liée au site (binding INITIATIVE).
// Une « clé Forge » (64 caractères hexadécimaux) reste dans le navigateur et dans l'URL du connecteur
// ChatGPT ; la base ne stocke que son empreinte SHA-256 (owner).
// direction « to-forge » : fiche créée par ChatGPT, à récupérer dans la Forge (lien /forge/#recevoir=<id>).
// direction « to-chatgpt » : fiche envoyée depuis la Forge, que ChatGPT peut lire.

export const KEY_PATTERN = /^[a-f0-9]{64}$/;
export const ID_PATTERN = /^[a-f0-9]{32}$/;
export const MAX_PAYLOAD = 1_000_000;
export const MAX_PENDING = 50;
export const TTL = 7 * 24 * 3600 * 1000;

export async function ownerOf(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

export class InboxError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** Accès D1. Toutes les lectures ignorent les fiches expirées. */
export function d1Inbox(db, now = () => Date.now()) {
  let ready = false;
  const setup = async () => {
    if (ready) return;
    await db.prepare('CREATE TABLE IF NOT EXISTS forge_inbox (id TEXT PRIMARY KEY, owner TEXT NOT NULL, direction TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL)').run();
    await db.prepare('CREATE INDEX IF NOT EXISTS forge_inbox_owner ON forge_inbox(owner, direction)').run();
    ready = true;
  };
  return {
    async put({ owner, direction, kind, name, sheet }) {
      const payload = JSON.stringify(sheet);
      if (payload.length > MAX_PAYLOAD) throw new InboxError('Fiche trop volumineuse (1 Mo maximum, portrait compris).', 413);
      await setup();
      await db.prepare('DELETE FROM forge_inbox WHERE expires <= ?').bind(now()).run();
      const count = await db.prepare('SELECT COUNT(*) AS n FROM forge_inbox WHERE owner=? AND direction=?').bind(owner, direction).first();
      if ((count?.n ?? 0) >= MAX_PENDING) throw new InboxError(`Trop de fiches en attente (${MAX_PENDING}) : récupérez-les ou supprimez-les d'abord.`, 429);
      const id = newId();
      const created = now();
      await db.prepare('INSERT INTO forge_inbox(id,owner,direction,kind,name,payload,created,expires) VALUES(?,?,?,?,?,?,?,?)')
        .bind(id, owner, direction, kind, String(name ?? '').slice(0, 200), payload, created, created + TTL).run();
      return { id, created, expires: created + TTL };
    },
    async list(owner, direction) {
      await setup();
      const { results } = await db.prepare('SELECT id,kind,name,created,expires FROM forge_inbox WHERE owner=? AND direction=? AND expires>? ORDER BY created DESC')
        .bind(owner, direction, now()).all();
      return results ?? [];
    },
    async get(id) {
      await setup();
      const row = await db.prepare('SELECT id,owner,direction,kind,name,payload,created,expires FROM forge_inbox WHERE id=? AND expires>?').bind(id, now()).first();
      return row ? { ...row, sheet: JSON.parse(row.payload), payload: undefined } : null;
    },
    async remove(id) {
      await setup();
      await db.prepare('DELETE FROM forge_inbox WHERE id=?').bind(id).run();
    },
  };
}

/** Même interface, en mémoire (tests). */
export function memoryInbox(now = () => Date.now()) {
  const rows = new Map();
  let counter = 0;
  const alive = row => row.expires > now();
  return {
    rows,
    async put({ owner, direction, kind, name, sheet }) {
      const payload = JSON.stringify(sheet);
      if (payload.length > MAX_PAYLOAD) throw new InboxError('Fiche trop volumineuse (1 Mo maximum, portrait compris).', 413);
      if ([...rows.values()].filter(row => alive(row) && row.owner === owner && row.direction === direction).length >= MAX_PENDING) throw new InboxError('Trop de fiches en attente.', 429);
      const id = (++counter).toString(16).padStart(32, '0');
      const created = now();
      rows.set(id, { id, owner, direction, kind, name, payload, created, expires: created + TTL });
      return { id, created, expires: created + TTL };
    },
    async list(owner, direction) {
      return [...rows.values()].filter(row => alive(row) && row.owner === owner && row.direction === direction)
        .sort((a, b) => b.created - a.created).map(({ id, kind, name, created, expires }) => ({ id, kind, name, created, expires }));
    },
    async get(id) {
      const row = rows.get(id);
      return row && alive(row) ? { ...row, sheet: JSON.parse(row.payload), payload: undefined } : null;
    },
    async remove(id) { rows.delete(id); },
  };
}
