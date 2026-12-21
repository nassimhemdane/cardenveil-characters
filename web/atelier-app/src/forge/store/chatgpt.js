// Liaison Forge ⇄ ChatGPT : clé Forge (dans ce navigateur) et boîte d'envoi du site (/api/forge-inbox).
// La clé figure dans l'URL du connecteur ChatGPT ; quiconque la connaît peut déposer des fiches
// dans votre boîte : régénérez-la si elle a circulé.
const KEY = 'forge:chatgpt-key';

export const getKey = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function createKey() {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(KEY, key);
  return key;
}

export const mcpUrl = (key, origin = location.origin) => `${origin}/api/mcp/${key}`;
export const RECEIVE_PATTERN = /^#recevoir=([a-f0-9]{32})$/;

async function call(path, init = {}) {
  const response = await fetch(path, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Service indisponible (${response.status}).`);
  return body;
}

const auth = key => ({ Authorization: `Bearer ${key}` });

/** Fiches en attente : { toForge, toChatgpt } (vide sans clé). */
export const pending = key => (key ? call('/api/forge-inbox', { headers: auth(key) }) : Promise.resolve({ toForge: [], toChatgpt: [] }));
/** Fiche déposée par ChatGPT : { id, kind, name, sheet }. */
export const receive = id => call(`/api/forge-inbox?id=${id}`);
export const discard = (id, key = getKey()) => call(`/api/forge-inbox?id=${id}`, { method: 'DELETE', headers: key ? auth(key) : {} });
/** Dépose une fiche de la Forge pour que ChatGPT la lise. */
export const send = (key, sheet, kind) => call('/api/forge-inbox', { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify({ sheet, kind }) });
