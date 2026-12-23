// Liaison Forge ⇄ ChatGPT : clé Forge (dans ce navigateur) et boîte d'envoi du site (/api/forge-inbox).
import { stripEmbeddedImages } from './prep.js';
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
// Les images embarquées (data URL) ne partent pas : la boîte est limitée à 1 Mo et ChatGPT ne lit que le texte.
// Elles sont remises au retour depuis la fiche locale de même identifiant (restoreImages).
export const send = (key, sheet, kind) => call('/api/forge-inbox', { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify({ sheet: stripEmbeddedImages(sheet), kind }) });

/** Remet dans `received` les images embarquées de `original` là où ChatGPT a renvoyé un champ vide (même chemin). */
export function restoreImages(received, original) {
  if (typeof original === 'string') return original.startsWith('data:') && (received === '' || received == null) ? original : received;
  if (Array.isArray(original) && Array.isArray(received)) {
    // Capacités, objets… : d'abord par nom (ChatGPT peut en ajouter, retirer ou réordonner), sinon par position.
    const byName = new Map(original.filter(item => item?.name).map(item => [item.name, item]));
    return received.map((item, index) => {
      const match = item?.name ? byName.get(item.name) : undefined;
      return restoreImages(item, match ?? (item?.name && byName.size ? undefined : original[index]));
    });
  }
  if (original && typeof original === 'object' && received && typeof received === 'object' && !Array.isArray(received)) {
    const out = { ...received };
    for (const [key, value] of Object.entries(original)) out[key] = restoreImages(received[key], value);
    for (const key of Object.keys(out)) if (out[key] === undefined && !(key in received)) delete out[key];
    return out;
  }
  return received;
}
