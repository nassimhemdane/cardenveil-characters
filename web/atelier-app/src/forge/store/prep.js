// Préparation d'un personnage ou d'une créature pour le site : archiveur d'images, résumé et difficulté (Gemini),
// pictogrammes (étape 1 Gemini → annotation ; étape 2 picto_model → pictogramme).
// Les résultats sont gardés dans l'enregistrement de la Forge (record.prep), jamais dans la fiche,
// avec l'empreinte des données dont ils dépendent : si la fiche change ensuite, le résultat est « à refaire ».
import { slugify } from '../model/sheet.js';

export const STEPS = Object.freeze({ IMAGES: 'images', METADATA: 'metadata', PICTOS: 'pictos' });

/** Empreinte courte (FNV-1a 32 bits) d'une valeur JSON. */
export function fingerprint(value) {
  const text = JSON.stringify(value ?? null);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0') + text.length.toString(16);
}

const images = sheet => [sheet?.portrait ?? '', sheet?.totem?.image ?? '', ...(sheet?.capacities ?? []).map(capacity => capacity?.image ?? '')];
const withoutImages = sheet => {
  const copy = JSON.parse(JSON.stringify(sheet ?? {})); // la fiche peut être un objet réactif Svelte
  for (const key of ['portrait', 'createdAt', 'updatedAt', 'catalog', 'download', 'printUrl', 'pageUrl']) delete copy[key];
  if (copy.totem && typeof copy.totem === 'object') delete copy.totem.image;
  for (const capacity of copy.capacities ?? []) if (capacity && typeof capacity === 'object') delete capacity.image;
  return copy;
};
// Sauvegarde d'une créature : objet, dont le DC suit l'équilibrage sans changer le pictogramme.
const saveText = save => (save && typeof save === 'object' ? [save.skill, save.effectOnSuccess, save.effectOnFailure] : save);
const abilities = sheet => ({
  capacities: (sheet?.capacities ?? []).map(capacity => [capacity?.name, capacity?.description, capacity?.value, capacity?.usage, capacity?.cost?.color, capacity?.incantation, saveText(capacity?.save)]),
  totem: [sheet?.totem?.nom, sheet?.totem?.description],
});

export const signatures = {
  [STEPS.IMAGES]: sheet => fingerprint(images(sheet)),
  [STEPS.METADATA]: sheet => fingerprint(withoutImages(sheet)),
  [STEPS.PICTOS]: sheet => fingerprint(abilities(sheet)),
};

/** Ce qui est utile pour ce personnage : pas d'archivage sans image, pas de pictogramme sans capacité. */
export function applicable(sheet, step) {
  if (step === STEPS.IMAGES) return images(sheet).some(Boolean);
  if (step === STEPS.PICTOS) return (sheet?.capacities ?? []).length > 0 || Boolean(sheet?.totem?.nom || sheet?.totem?.description);
  return true;
}

/** État d'une étape : 'done' | 'stale' (fiche modifiée depuis) | 'todo' | 'none' (sans objet). */
export function stepState(record, step) {
  if (!applicable(record?.sheet, step)) return 'none';
  const done = record?.prep?.[step];
  if (!done?.signature) return 'todo';
  return done.signature === signatures[step](record.sheet) ? 'done' : 'stale';
}

export const STEP_LABELS = {
  [STEPS.IMAGES]: 'Archiveur d’images',
  [STEPS.METADATA]: 'Résumé et difficulté',
  [STEPS.PICTOS]: 'Pictogrammes',
};

/** Identifiant du personnage sur le site (copie du site : le sien ; sinon tiré du nom). */
export const publicId = record => (record?.origin?.type === 'site'
  ? String(record.origin.key ?? '').replace(/^(character|creature):/, '')
  : slugify(record?.sheet?.identity?.nom) || slugify(record?.sheet?.id) || (record?.kind === 'creature' ? 'creature' : 'personnage'));

/** Alertes de publication : ce qui n'est pas fait, ou à refaire, pour une fiche (sans rien bloquer). */
export function publishAlerts(record, mode) {
  const alerts = [];
  const state = step => stepState(record, step);
  if (state(STEPS.IMAGES) === 'todo') alerts.push('Images non archivées : elles partent telles quelles, sans compression.');
  if (state(STEPS.IMAGES) === 'stale') alerts.push('Images modifiées depuis l’archivage : archiveur à relancer.');
  if (state(STEPS.METADATA) === 'todo') alerts.push(mode === 'add'
    ? 'Résumé et difficulté non générés : la fiche du catalogue sera sans résumé ni difficulté.'
    : 'Résumé et difficulté non régénérés : ceux du site sont conservés.');
  if (state(STEPS.METADATA) === 'stale') alerts.push('Fiche modifiée depuis le résumé : résumé et difficulté à refaire.');
  if (state(STEPS.PICTOS) === 'todo') alerts.push(mode === 'add'
    ? 'Pictogrammes non trouvés : le mode Pictogrammes montrera les illustrations.'
    : 'Pictogrammes non recalculés : ceux des capacités renommées disparaîtront.');
  if (state(STEPS.PICTOS) === 'stale') alerts.push('Capacités modifiées depuis les pictogrammes : à refaire.');
  return alerts;
}

/** Résultats à joindre à la publication (seulement ceux qui sont à jour). */
export function publishExtras(record) {
  const extras = {};
  if (stepState(record, STEPS.METADATA) === 'done') extras.metadata = record.prep.metadata.value;
  if (stepState(record, STEPS.PICTOS) === 'done') extras.pictos = record.prep.pictos.mapping;
  return extras;
}

/** Résultats à jour pas encore publiés (une copie du site peut être republiée pour eux seuls). */
export const unpublishedExtras = record => [STEPS.METADATA, STEPS.PICTOS]
  .filter(step => stepState(record, step) === 'done' && !record.prep[step].published);

async function call(body, password) {
  const response = await fetch('/api/forge-ai', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${password}` },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Assistant indisponible (${response.status}).`);
  return result;
}

/** Résumés, difficulté et classes proposés par Gemini. */
/** Fiche sans ses images embarquées (data URL) : Gemini ne lit que le texte, et le serveur limite la taille des requêtes. */
export function stripEmbeddedImages(value) {
  if (typeof value === 'string') return value.startsWith('data:') ? '' : value;
  if (Array.isArray(value)) return value.map(stripEmbeddedImages);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stripEmbeddedImages(item)]));
  return value;
}
export const generateMetadata = (sheet, password) => call({ task: 'metadata', sheet: stripEmbeddedImages(sheet) }, password);
/** Étape 1 : annotation ontologique des capacités par Gemini (aucun pictogramme). */
export const annotate = (sheet, id, password) => call({ task: 'annotate', sheet: stripEmbeddedImages(sheet), id }, password);
/** Capacité écrite en langage naturel → formel (ontologie V0.4) vérifié → capacité Cardenveil rédigée. */
/** Contexte envoyé avec une traduction : toute la fiche utile à Gemini, sans les images. */
export const abilityContext = sheet => sheet ? {
  identity: sheet.identity, stats: sheet.stats, narrative: sheet.narrative,
  totem: { nom: sheet.totem?.nom ?? '', description: sheet.totem?.description ?? '' },
  capacities: (sheet.capacities ?? []).map(({ name, description, usage, value, save, incantation }) => ({ name, description, usage, value, save, incantation })),
} : undefined;
export const translateAbility = (text, sheet, password, target = 'capacity') =>
  call({ task: 'ability', target, text, sheet: abilityContext(sheet) }, password);
