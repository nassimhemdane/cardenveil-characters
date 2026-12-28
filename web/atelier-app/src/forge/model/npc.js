// Créature : format natif `cardenveil-npc` (schemaVersion 1), celui du bestiaire du site et du
// tracker Initiative (web/initiative-app/common/CardenveilNpc.ts). La fiche vierge, les règles de
// tier et les codes de capacité reprennent exactement les valeurs du tracker ; un test les compare.
import { intOrText } from './sheet.js';

export const NPC_TEMPLATE = 'cardenveil-npc';

/** Règles de tier (NpcTierRules du tracker). `rank` : rang de capacité maximal sans avertissement. */
export const TIER_RULES = {
  1: { name: 'Sbire', actions: 1, bonusActions: 0, reactions: 0, breaks: 0, draw: [0, 0], rank: 0, weight: 0.5 },
  2: { name: 'Mineur', actions: 1, bonusActions: 0, reactions: 1, breaks: 0, draw: [0, 0], rank: 0, weight: 1 },
  3: { name: 'Standard', actions: 1, bonusActions: 1, reactions: 1, breaks: 1, draw: [1, 2], rank: 2, weight: 1 },
  4: { name: 'Majeur', actions: null, bonusActions: null, reactions: null, breaks: 2, draw: [2, 3], rank: 3, weight: 1 },
  5: { name: 'Boss', actions: null, bonusActions: null, reactions: null, breaks: 3, draw: [2, 5], rank: 3, weight: 1 },
  6: { name: 'Calamité', actions: null, bonusActions: null, reactions: null, breaks: null, draw: null, rank: 3, weight: 1 },
};
export const TIERS = Object.entries(TIER_RULES).map(([id, rule]) => ({ id: Number(id), ...rule }));

/** Codes de capacité (NpcCapacityCodes du tracker) : coût 2 / 5 / 9, couleur, rang. */
export const CAPACITY_CODES = {
  AT: { color: null, cost: 0, multiplier: 0.75, rank: 0, family: 'Attaque gratuite' },
  R1: { color: 'red', cost: 2, multiplier: 1, rank: 1, family: 'Assaut' },
  N1: { color: 'black', cost: 2, multiplier: 1, rank: 1, family: 'Manœuvre' },
  R2: { color: 'red', cost: 5, multiplier: 1.3, rank: 2, family: 'Assaut' },
  N2: { color: 'black', cost: 5, multiplier: 1.3, rank: 2, family: 'Manœuvre' },
  R3: { color: 'red', cost: 9, multiplier: 1.6, rank: 3, family: 'Assaut' },
  N3: { color: 'black', cost: 9, multiplier: 1.6, rank: 3, family: 'Manœuvre' },
};
export const CODE_LIST = Object.keys(CAPACITY_CODES);
export const NPC_USAGES = ['Action', 'Bonus Action', 'Réaction', 'Action légendaire', 'Réaction légendaire', 'Action mythique'];
export const DAMAGE_MODES = [['DB', 'DB — dégâts de base d\'une arme'], ['VB', 'VB — valeur brute (N × Mod) d6'], ['FIXED', 'Fixe']];
export const SIZES = [['TP', 'Très petite'], ['P', 'Petite'], ['M', 'Moyenne'], ['G', 'Grande'], ['TG', 'Très grande'], ['Gig', 'Gigantesque']];

/** Fiche vierge : les valeurs par défaut de normalizeNpc (tracker), sans identifiant. */
export const BLANK_NPC = Object.freeze({
  templateId: NPC_TEMPLATE,
  schemaVersion: 1,
  id: null,
  portrait: null,
  identity: { nom: '', niveau: null, tier: null, taille: 'M', typeCreature: null },
  stats: { force: 10, agilite: 10, esprit: 10, social: 10 },
  derived: { pvMax: null, mouvement: null, initiative: null, zoneControle: 1.5, seuilMiss: 1, seuilCritique: 1, seuilPerception: null },
  skills: { maitrisees: [] },
  defense: { armure: 0, resistancesMineures: [], resistancesMajeures: [], immunites: [], vulnerabilitesMineures: [], vulnerabilitesMajeures: [] },
  legendaryBreaks: { nombre: null, sacrificeSupplementaire: null },
  resources: { actions: null, bonusActions: null, reactions: null },
  weapons: [],
  equipment: { armes: [], armure: { nom: '', valeur: null, deflexion: 1 }, autres: [] },
  directive: { description: '', prioritesCiblage: [], conditionsDefaite: '' },
  passives: { pioche: 0, modesDeplacement: ['marche'], sens: [], effetsRegionaux: [], traits: [] },
  totem: null,
  capacities: [],
  phases: [],
  loot: { feats: [] },
  abstract: { equivalentPj: null, budgetCaracteristiques: null, budgetVitalite: null, budgetOffensif: { global: null, action: null, bonusAction: null, reaction: null } },
  narrative: {},
  notes: '',
});

/** Éléments vierges des listes (elementDefaults du tracker, complétés des champs du bestiaire). */
export const NPC_ITEMS = Object.freeze({
  weapons: { id: '', nom: '', de: null, caracteristique: 'force', bonusDegats: 0, typeDegats: [], proprietes: [] },
  capacities: {
    id: '', name: '', image: '', description: '', usage: 'Action', code: 'AT', cost: { color: null, total: 0 },
    resourceCost: { actions: 1, bonusActions: 0, reactions: 0 }, damage: [], incantation: null, save: null, concentration: false, trigger: null,
  },
  damage: { mode: 'DB', value: 1, weaponId: '', damageType: '' },
  save: { skill: 'acrobaties', dc: 15, effectOnSuccess: 'Moitié des dégâts' },
  traits: { nom: '', description: '' },
  phases: { nom: '', declencheur: '', description: '', modifications: {}, capacitesDebloquees: [], capacitesDesactivees: [] },
});
export const blankNpcItem = list => structuredClone(NPC_ITEMS[list]);

const S = type => ({ kind: 'scalar', type });
const U = (...types) => ({ kind: 'union', of: types.map(S) });
const L = items => ({ kind: 'list', items });
const O = fields => ({ kind: 'object', fields: Object.fromEntries(Object.entries(fields).map(([key, type]) => [key, { type, required: false }])) });
const NUM = U('int', 'float', 'null');
const TEXT = S('str');
/** Types des champs, pour la saisie typée (coerce) : même structure que le contrat rpsheet. */
export const NPC_SCHEMA = O({
  templateId: TEXT, schemaVersion: S('int'), id: U('str', 'null'), portrait: U('str', 'null'),
  identity: O({ nom: TEXT, niveau: NUM, tier: U('int', 'null'), taille: U('str', 'null'), typeCreature: U('str', 'null'), rang: U('str', 'null') }),
  stats: O({ force: S('int'), agilite: S('int'), esprit: S('int'), social: S('int') }),
  derived: O({ pvMax: NUM, mouvement: NUM, initiative: NUM, zoneControle: NUM, seuilMiss: NUM, seuilCritique: NUM, seuilPerception: NUM }),
  skills: O({ maitrisees: L(TEXT) }),
  defense: O({ armure: NUM, resistancesMineures: L(TEXT), resistancesMajeures: L(TEXT), immunites: L(TEXT), vulnerabilitesMineures: L(TEXT), vulnerabilitesMajeures: L(TEXT) }),
  legendaryBreaks: O({ nombre: U('int', 'null'), sacrificeSupplementaire: U('str', 'null') }),
  resources: O({ actions: U('int', 'null'), bonusActions: U('int', 'null'), reactions: U('int', 'null'), legendaryActions: U('int', 'null'), legendaryReactions: U('int', 'null') }),
  weapons: L(O({ id: TEXT, nom: TEXT, de: U('int', 'str', 'null'), caracteristique: TEXT, bonusDegats: NUM, typeDegats: L(TEXT), proprietes: L(TEXT) })),
  equipment: O({ armes: L({ kind: 'any' }), armure: O({ nom: TEXT, valeur: NUM, deflexion: NUM }), autres: L(TEXT) }),
  directive: O({ description: TEXT, prioritesCiblage: L(TEXT), conditionsDefaite: TEXT }),
  passives: O({ pioche: NUM, modesDeplacement: L(TEXT), sens: L(TEXT), effetsRegionaux: L(TEXT), traits: L(O({ nom: TEXT, description: TEXT })) }),
  totem: { kind: 'any' },
  capacities: L(O({
    id: TEXT, name: TEXT, image: TEXT, description: TEXT, usage: TEXT, code: U('str', 'null'),
    cost: O({ color: U('str', 'null'), total: NUM }), resourceCost: O({ actions: NUM, bonusActions: NUM, reactions: NUM }),
    damage: L(O({ mode: TEXT, value: NUM, weaponId: U('str', 'null'), damageType: U('str', 'null') })),
    incantation: U('str', 'null'), save: O({ skill: TEXT, dc: NUM, effectOnSuccess: U('str', 'null'), effectOnFailure: U('str', 'null') }),
    concentration: S('bool'), trigger: U('str', 'null'), portee: U('str', 'null'), zone: U('str', 'null'), categorie: U('str', 'null'), nature: U('str', 'null'),
  })),
  phases: L({ kind: 'any' }), loot: { kind: 'any' },
  abstract: O({ equilibrageAuto: U('bool', 'null'), equivalentPj: NUM, budgetCaracteristiques: NUM, budgetVitalite: NUM, regenerationParRound: NUM, reductionDegats: NUM, reductionRounds: NUM, repartition: { kind: 'any' },
    budgetOffensif: O({ global: NUM, action: NUM, bonusAction: NUM, reaction: NUM }) }),
  narrative: { kind: 'any' }, notes: TEXT,
});

export function slugifyNpc(text) {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}

export function createNpc({ name = '', random = Math.random } = {}) {
  const npc = structuredClone(BLANK_NPC);
  npc.id = `${slugifyNpc(name) || 'creature'}-${Array.from({ length: 6 }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(random() * 36)]).join('')}`;
  npc.identity.nom = name;
  return npc;
}

export const isNpc = value => value?.templateId === NPC_TEMPLATE || (value?.templateId == null && (value?.identity?.tier != null || value?.identity?.typeCreature != null));

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Complète une créature importée avec les valeurs par défaut, sans rien retirer (comme mergeNpcDefaults). */
export function withNpcDefaults(source, defaults = BLANK_NPC) {
  const result = structuredClone(source);
  (function fill(target, base) {
    for (const [key, value] of Object.entries(base)) {
      if (!(key in target) || target[key] === undefined) target[key] = structuredClone(value);
      else if (isObject(value) && isObject(target[key])) fill(target[key], value);
    }
  })(result, defaults);
  if (!result.id) result.id = createNpc({ name: result.identity?.nom }).id;
  return result;
}

/**
 * Validation structurelle (celle du tracker) : sections objets/tableaux, tier 1-6, codes connus,
 * compteurs entiers. Retourne [{ severity, code, path, message }] ; les erreurs bloquent l'import.
 */
export function validateNpc(npc) {
  const issues = [];
  const push = (severity, code, path, message) => issues.push({ severity, code, path, message });
  if (!isObject(npc)) { push('error', 'type', '', 'Une créature doit être un objet JSON.'); return issues; }
  if (!isNpc(npc)) push('error', 'format', 'templateId', 'Format cardenveil-npc attendu (templateId, ou identité avec tier / typeCreature).');
  for (const [key, value] of Object.entries(BLANK_NPC)) {
    if (!(key in npc) || npc[key] === null) continue;
    if (isObject(value) && !isObject(npc[key])) push('error', 'type', key, `${key} : objet attendu.`);
    if (Array.isArray(value) && !Array.isArray(npc[key])) push('error', 'type', key, `${key} : liste attendue.`);
  }
  const tier = npc.identity?.tier;
  if (tier != null && !TIER_RULES[tier]) push('error', 'tier', 'identity.tier', 'Le tier doit être un entier de 1 à 6.');
  for (const key of ['force', 'agilite', 'esprit', 'social']) {
    if (!Number.isFinite(npc.stats?.[key])) push('error', 'type', `stats.${key}`, `stats.${key} : nombre attendu.`);
  }
  (npc.capacities ?? []).forEach((capacity, index) => {
    if (!isObject(capacity)) { push('error', 'type', `capacities.${index}`, `capacities.${index} : objet attendu.`); return; }
    if (capacity.code != null && !CAPACITY_CODES[capacity.code]) push('warning', 'code', `capacities.${index}.code`, `${capacity.name || `capacité ${index + 1}`} : code « ${capacity.code} » inconnu (AT, R1-R3, N1-N3).`);
  });
  for (const key of Object.keys(npc)) {
    if (!(key in BLANK_NPC)) push('warning', 'unknown', key, `${key} : champ hors du format natif, conservé.`);
  }
  return issues;
}

export const npcIntOrText = intOrText;
