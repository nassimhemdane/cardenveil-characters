// Enregistrements de la Forge : une fiche rpsheet + son statut local.
// Le statut (brouillon / validé) appartient à la Forge et n'est jamais écrit dans la fiche :
// le fichier exporté reste un rpsheet pur, et tout import arrive en brouillon.
import { createSheet, shortId, slugify } from './sheet.js';
import { createNpc } from './npc.js';

export const RECORD_VERSION = 1;
export const STATUS = Object.freeze({ DRAFT: 'draft', VALIDATED: 'validated' });
/** Cadre de jeu : l'Aventure simple est le socle ; le mode Campagne (progression, maîtrises…) est en conception. */
export const MODES = [
  { id: 'aventure', label: 'Aventure', ready: true },
  { id: 'campagne', label: 'Campagne', ready: false, note: "En cours de conception : axes de progression, maîtrises d'armes et de couleurs, éveils." },
];

const clone = value => structuredClone(value);

export const KINDS = Object.freeze({ CHARACTER: 'character', CREATURE: 'creature' });

export function newRecord(sheet, { now = new Date().toISOString(), random = Math.random, origin = { type: 'new' }, kind = KINDS.CHARACTER } = {}) {
  return {
    recordVersion: RECORD_VERSION,
    id: `r-${Date.parse(now).toString(36)}-${shortId(random)}${shortId(random)}`,
    status: STATUS.DRAFT,
    kind,
    mode: 'aventure',
    createdAt: now,
    updatedAt: now,
    validatedAt: null,
    origin,
    sheet: clone(sheet),
  };
}

export function createRecord(options = {}) {
  const sheet = options.kind === KINDS.CREATURE ? createNpc(options) : createSheet(options);
  return newRecord(sheet, options);
}

/** Retourne une copie mise à jour ; `change(sheet)` modifie la fiche clonée. */
export function editSheet(record, change, now = new Date().toISOString()) {
  if (record.status !== STATUS.DRAFT) throw new Error('Un personnage validé doit repasser en brouillon pour être modifié.');
  const sheet = clone(record.sheet);
  change(sheet);
  sheet.updatedAt = now;
  return { ...record, sheet, updatedAt: now };
}

export function rename(record, name, now) {
  return editSheet(record, sheet => { sheet.identity.nom = name; }, now);
}

export function validate(record, now = new Date().toISOString()) {
  return { ...record, status: STATUS.VALIDATED, validatedAt: now, updatedAt: now };
}

export function reopen(record, now = new Date().toISOString()) {
  return { ...record, status: STATUS.DRAFT, validatedAt: null, updatedAt: now };
}

/** Copie toujours en brouillon, avec un nouvel identifiant de fiche. */
export function duplicate(record, { now = new Date().toISOString(), random = Math.random } = {}) {
  const sheet = clone(record.sheet);
  const name = sheet.identity?.nom ? `${sheet.identity.nom} (copie)` : '';
  sheet.identity.nom = name;
  sheet.id = `${slugify(name) || 'personnage'}-${shortId(random)}`;
  sheet.createdAt = now;
  sheet.updatedAt = now;
  return newRecord(sheet, { now, random, origin: { type: 'duplicate', from: record.id }, kind: record.kind ?? KINDS.CHARACTER });
}

/** Fiche chargée depuis le site (personnage du catalogue ou PNJ du bestiaire). */
export const isExisting = record => record?.origin?.type === 'site';

/** Modifiable : brouillon, pas en lecture seule, et fiche du site seulement si l'option est cochée. */
export const isEditable = (record, editExisting = false) =>
  record?.status === STATUS.DRAFT && !record?.readOnly && (!isExisting(record) || editExisting);

const filled = value => value !== undefined && value !== null && String(value).trim() !== '';

/** Résumé pour la liste : seules les informations réellement renseignées sont retournées. */
export function summarize(record) {
  const { sheet } = record;
  const summary = { id: record.id, kind: record.kind ?? KINDS.CHARACTER, status: record.status, updatedAt: record.updatedAt, validatedAt: record.validatedAt };
  const creature = record.kind === KINDS.CREATURE;
  const fields = creature ? {
    name: sheet.identity?.nom,
    tier: sheet.identity?.tier,
    level: sheet.identity?.niveau,
    type: sheet.identity?.typeCreature,
    portrait: sheet.portrait,
  } : {
    name: sheet.identity?.nom,
    race: sheet.identity?.race,
    level: sheet.identity?.niveau,
    player: sheet.identity?.joueur,
    totem: sheet.totem?.nom,
    portrait: sheet.portrait,
  };
  for (const [key, value] of Object.entries(fields)) if (filled(value)) summary[key] = String(value).trim();
  return summary;
}

export function sortRecords(records) {
  return [...records].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

/** Migration des enregistrements stockés (aucune pour l'instant : version 1). */
export function migrateRecord(record) {
  if (!record || typeof record !== 'object' || !record.sheet) return null;
  if ((record.recordVersion ?? 1) > RECORD_VERSION) return { ...record, readOnly: true };
  return { recordVersion: RECORD_VERSION, kind: 'character', mode: 'aventure', ...record };
}
