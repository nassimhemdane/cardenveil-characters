// Publication des personnages de la Forge sur le site (/api/publish).
// Chaque personnage devient une archive Final/<id>.zip, au même format que celles du catalogue :
// <id>.rpsheet.json, assets/<id>/… et metadata.json. Le serveur les écrit dans le dépôt en un commit,
// puis Cloudflare reconstruit le site.
import { zipSync, strToU8 } from 'fflate';
import { KINDS, isExisting } from '../model/records.js';
import { SITE_CATALOG_KEYS, slugify } from '../model/sheet.js';
import { parseImport } from '../model/io.js';
import { STEP_LABELS, publishAlerts, unpublishedExtras } from './prep.js';

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const PASSWORD_KEY = 'forge:publish-password';

export const savedPassword = () => { try { return sessionStorage.getItem(PASSWORD_KEY) ?? ''; } catch { return ''; } };
export const rememberPassword = value => { try { sessionStorage.setItem(PASSWORD_KEY, value); } catch { /* navigation privée */ } };

/** Identifiant du personnage du site d'où vient une copie de la Forge (« character:gawain » → « gawain »). */
export const siteId = record => (isExisting(record) ? String(record.origin.key ?? '').replace(/^(character|creature):/, '') : '');

/** Copie du site modifiée dans la Forge. */
export const isModified = record => Boolean(record.updatedAt && record.createdAt && record.updatedAt > record.createdAt);

const SECTION_LABELS = {
  identity: 'Identité', portrait: 'Portrait', stats: 'Caractéristiques', statBonuses: 'Bonus de caractéristiques',
  progression: 'Progression', derived: 'Statistiques secondaires', defense: 'Défenses', resources: 'Ressources',
  skills: 'Compétences', weapons: 'Armes', inventory: 'Inventaire', totem: 'Totem', narrative: 'Profil narratif',
  actions: 'Actions', reactions: 'Réactions', tokens: 'Jetons', capacities: 'Capacités', notes: 'Notes',
  abilityControls: 'Contrôle des capacités', weaponMasteries: 'Maîtrises d’armes', elementalMasteries: 'Maîtrises élémentaires',
  directive: 'Directive', passives: 'Traits et passifs', legendaryBreaks: 'Ruptures légendaires', phases: 'Phases', loot: 'Butin', abstract: 'Profil abstrait',
  equipment: 'Équipement', inventoryItems: 'Objets du sac', feats: 'Feats',
};
const IGNORED = new Set(['id', 'createdAt', 'updatedAt', 'schemaVersion', 'templateId', ...SITE_CATALOG_KEYS]);
const stable = value => JSON.stringify(value, (key, item) => (item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]])) : item));

/** Sections modifiées par rapport à la fiche publiée (libellés lisibles). */
export function changedSections(sheet, published) {
  if (!published) return [];
  const keys = new Set([...Object.keys(sheet ?? {}), ...Object.keys(published)]);
  return [...keys].filter(key => !IGNORED.has(key) && stable(sheet?.[key] ?? null) !== stable(published[key] ?? null))
    .map(key => SECTION_LABELS[key] ?? key);
}

/** Fiches du site, normalisées comme dans la Forge pour que la comparaison ne voie que les vraies modifications. */
export function publishedSheets(charactersJson) {
  const result = new Map();
  for (const raw of Array.isArray(charactersJson) ? charactersJson : []) {
    const { sheets } = parseImport(JSON.stringify(raw), 'catalogue');
    if (sheets[0]) result.set(raw.id, { sheet: sheets[0].sheet, catalog: raw.catalog ?? null, name: raw.identity?.nom ?? raw.id });
  }
  return result;
}

/** Créatures du bestiaire du site (/data/bestiaire/all.json), normalisées comme dans la Forge. */
export function publishedCreatures(creaturesJson) {
  const { sheets } = parseImport(JSON.stringify(creaturesJson), 'bestiaire');
  return new Map(sheets.map(({ sheet }) => [sheet.id, { sheet, catalog: null, name: sheet.identity?.nom ?? sheet.id }]));
}

/** Champs sans lesquels une créature ne peut pas rejoindre le bestiaire. */
export function creatureMissing(npc) {
  return [['nom', npc.identity?.nom?.trim()], ['tier', npc.identity?.tier], ['niveau', Number.isFinite(npc.identity?.niveau)], ['PV max', Number.isFinite(npc.derived?.pvMax)]]
    .filter(([, value]) => !value).map(([label]) => label);
}

/**
 * Personnages publiables : copies du site modifiées (à écraser) et personnages créés dans la Forge (à ajouter).
 * @returns [{ record, mode: 'overwrite'|'add', id, name, changes, conflict }]
 */
export function candidates(records, published, kind = KINDS.CHARACTER) {
  const creature = kind === KINDS.CREATURE;
  const alertsOf = publishAlerts;
  const list = [];
  for (const record of records) {
    if ((record.kind ?? KINDS.CHARACTER) !== kind) continue;
    const name = record.sheet?.identity?.nom || 'Sans nom';
    if (isExisting(record)) {
      const id = siteId(record);
      if (!published.has(id)) continue;
      const changes = isModified(record) ? changedSections(record.sheet, published.get(id).sheet) : [];
      // Une copie du site peut être republiée pour son seul résumé ou ses seuls pictogrammes.
      const extras = unpublishedExtras(record).map(step => STEP_LABELS[step]);
      if (changes.length || extras.length) list.push({ record, mode: 'overwrite', id, name, changes: [...changes, ...extras], conflict: false, alerts: alertsOf(record, 'overwrite') });
    } else {
      const id = slugify(record.sheet?.identity?.nom) || slugify(record.sheet?.id) || '';
      list.push({ record, mode: 'add', id, name, changes: [], conflict: published.has(id), alerts: alertsOf(record, 'add') });
    }
  }
  return list.sort((a, b) => (a.mode === b.mode ? a.name.localeCompare(b.name, 'fr') : a.mode === 'overwrite' ? -1 : 1));
}

const MIME_EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

function decodeDataUrl(value) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(value);
  if (!match || !MIME_EXTENSIONS[match[1]]) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return { bytes, extension: MIME_EXTENSIONS[match[1]] };
}

async function loadImage(value, fetchBytes) {
  if (typeof value !== 'string' || !value) return null;
  if (value.startsWith('data:')) return decodeDataUrl(value);
  if (!value.startsWith('/') && !value.startsWith(location.origin)) return null;
  const extension = (value.split(/[?#]/)[0].split('.').pop() || '').toLowerCase();
  if (!['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(extension)) return null;
  const bytes = await fetchBytes(value).catch(() => null);
  return bytes ? { bytes, extension: extension === 'jpeg' ? 'jpg' : extension } : null;
}

const defaultFetchBytes = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

/**
 * Archive du personnage, au format des archives du catalogue (Final/<id>.zip).
 * Les images (URL du site ou données intégrées) deviennent des fichiers assets/<id>/….
 */
export async function buildArchive(sheet, id, { catalog = null, fetchBytes = defaultFetchBytes } = {}) {
  const copy = structuredClone(sheet);
  SITE_CATALOG_KEYS.forEach(key => delete copy[key]);
  copy.id = id;
  const files = {};
  const store = async (value, name) => {
    const image = await loadImage(value, fetchBytes);
    if (!image) return '';
    const path = `assets/${id}/${name}.${image.extension}`;
    files[path] = [image.bytes, { level: 0 }];
    return `/${path}`;
  };
  copy.portrait = await store(copy.portrait, 'portrait');
  if (copy.totem && typeof copy.totem === 'object') copy.totem.image = await store(copy.totem.image, 'totem');
  for (const [index, capacity] of (copy.capacities ?? []).entries()) {
    if (capacity && typeof capacity === 'object') capacity.image = await store(capacity.image, `capacity-${index + 1}`);
  }
  files[`${id}.rpsheet.json`] = strToU8(JSON.stringify(copy, null, 2) + '\n');
  const metadata = catalog ?? { loreSummary: '', gameplaySummary: '', difficulty: null, creator: '', class: [] };
  files['metadata.json'] = strToU8(JSON.stringify(metadata, null, 2) + '\n');
  return zipSync(files, { level: 6 });
}

/** Fiche publiée d'une créature : portrait à envoyer à part, images intégrées des capacités retirées (le bestiaire montre leurs pictogrammes). */
export function buildCreature(sheet, id) {
  const npc = structuredClone(sheet);
  npc.templateId = 'cardenveil-npc';
  npc.id = id;
  const portrait = typeof npc.portrait === 'string' && npc.portrait.startsWith('data:') ? decodeDataUrl(npc.portrait) : null;
  if (portrait?.extension === 'svg') throw new Error(`${npc.identity?.nom || id} : portrait SVG non accepté, choisissez une image.`);
  if (typeof npc.portrait !== 'string' || !npc.portrait.startsWith('/bestiaire-assets/')) npc.portrait = null;
  for (const holder of [npc.totem, ...(npc.capacities ?? [])]) {
    if (typeof holder?.image === 'string' && holder.image.startsWith('data:')) holder.image = '';
  }
  return { npc, portrait };
}

function toBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

async function call(path, init) {
  const response = await fetch(path, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Service indisponible (${response.status}).`);
  return body;
}

const auth = password => ({ Authorization: `Bearer ${password}` });

/** { configured } ; avec un mot de passe, le vérifie (erreur s'il est faux). */
export const status = password => call('/api/publish', password ? { headers: auth(password) } : {});

async function sendBlob(bytes, password) {
  const { sha } = await call('/api/publish?step=blob', {
    method: 'POST',
    headers: { ...auth(password), 'Content-Type': 'application/json' },
    body: `{"encoding":"base64","content":"${toBase64(bytes)}"}`,
  });
  return sha;
}

/**
 * Publie les fiches choisies : une archive envoyée par personnage, puis un seul commit.
 * @param items [{ kind?, sheet, id, mode, name, catalog, metadata?, pictos? }]
 */
export async function publish(items, password, { onProgress = () => {}, fetchBytes } = {}) {
  const sent = [];
  for (const [index, item] of items.entries()) {
    onProgress(`Préparation de ${item.name} (${index + 1}/${items.length})…`);
    if (item.kind === KINDS.CREATURE) {
      const { npc, portrait } = buildCreature(item.sheet, item.id);
      sent.push({
        id: item.id, mode: item.mode, name: item.name, npc,
        ...(portrait ? { portrait: { blob: await sendBlob(portrait.bytes, password), extension: portrait.extension } } : {}),
        ...(item.metadata ? { metadata: item.metadata } : {}),
        ...(item.pictos ? { pictos: item.pictos } : {}),
      });
      continue;
    }
    const archive = await buildArchive(item.sheet, item.id, { catalog: item.catalog, fetchBytes });
    const sha = await sendBlob(archive, password);
    sent.push({
      id: item.id, mode: item.mode, name: item.name, blob: sha,
      ...(item.metadata ? { metadata: item.metadata } : {}),
      ...(item.pictos ? { pictos: item.pictos } : {}),
    });
  }
  onProgress('Enregistrement sur le site…');
  return call('/api/publish', {
    method: 'POST',
    headers: { ...auth(password), 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: sent }),
  });
}
