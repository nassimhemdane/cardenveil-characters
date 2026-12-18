// Données de référence communes à tous les personnages.
// - Les textes (races, traits, compétences, aspects, malus) sont générés depuis les règles publiques
//   par scripts/export_forge_reference.py : ils ne sont jamais recopiés à la main.
// - Les effets chiffrés des races sont décrits ici, à la main, avec leur source : la Forge n'en
//   déduit aucun du texte. Ils ne s'appliquent que sur demande (bouton « Appliquer les bonus raciaux »).
import generated from './rules.generated.json' with { type: 'json' };

export const STATS = [
  { id: 'force', label: 'Force', short: 'FOR' },
  { id: 'agilite', label: 'Agilité', short: 'AGI' },
  { id: 'esprit', label: 'Esprit', short: 'ESP' },
  { id: 'social', label: 'Social', short: 'SOC' },
];
export const statLabel = id => STATS.find(stat => stat.id === id)?.label ?? id;

/** Races jouables : { id, label, heading, traits: [{ title, text }] }. */
export const RACES = generated.races;
/** Compétences : { id (clé rpsheet), label, stat, description, combat }. */
export const SKILLS = generated.skills;
/** Aspects liés aux caractéristiques : { id (clé narrative), label, stat, description, example }. */
export const ASPECTS = generated.aspects;
/** Malus des caractéristiques ≤ 5 : { [stat]: [{ title, details }] } (table d6). */
export const PENALTIES = generated.penalties;

const SOURCE = 'Règles — Races jouables';
const force = sheet => (Number.isInteger(sheet?.stats?.force) ? sheet.stats.force : null);

/**
 * Effets chiffrés des races. `bonuses` modifient une valeur calculée (voir rules/derive.js) :
 * apply(valeurDeBase, fiche) → valeur avec le bonus racial.
 * `extraSkills` : maîtrises supplémentaires, qui peuvent dépasser le plafond par caractéristique.
 * `defenses` : résistances, vulnérabilités et immunités (affichage ; la fiche n'a pas de champ dédié).
 */
export const RACE_MECHANICS = {
  humain: {
    extraSkills: 2,
    bonuses: [{ path: 'resources.tokens.social', label: 'Tokens de Social', effect: '+2', source: SOURCE, apply: base => base + 2 }],
  },
  'haut-elfe': {
    bonuses: [{ path: 'abilityControls.knownAbilities', label: 'Capacités connues', effect: '+1 capacité', source: SOURCE, apply: base => base + 1 }],
  },
  'demi-elfe': { extraSkills: 1 },
  nain: {
    bonuses: [{ path: 'derived.pvMax', label: 'PV max', effect: '+2 × Force', source: SOURCE, apply: (base, sheet) => (force(sheet) === null ? null : base + 2 * force(sheet)) }],
  },
  centaure: {
    bonuses: [{ path: 'derived.mouvement', label: 'Mouvement', effect: '× 1,5 (arrondi inférieur)', source: SOURCE, apply: base => Math.floor(base * 1.5) }],
  },
  tieffelin: { defenses: [{ kind: 'Résistance majeure', damage: 'Feu' }] },
  aasimar: { defenses: [{ kind: 'Résistance majeure', damage: 'Radiant' }] },
  goliath: { defenses: [{ kind: 'Résistance majeure', damage: 'Glace' }] },
  drakeide: {
    defenses: [{ kind: 'Résistance majeure', damage: 'Feu, Foudre, Glace ou Toxique (au choix)' }],
    bonuses: [{ path: 'defense.armure', label: 'Armure', effect: '+1 (écailles, cumulable)', source: SOURCE, apply: base => base + 1 }],
  },
  sporelins: { defenses: [{ kind: 'Résistance majeure', damage: 'Toxique' }, { kind: 'Immunité', damage: 'Saignement' }, { kind: 'Vulnérabilité majeure', damage: 'Glace' }] },
  'mort-vivant': { defenses: [{ kind: 'Résistance majeure', damage: 'Nécrotique' }, { kind: 'Vulnérabilité majeure', damage: 'Radiant' }] },
  'homme-poisson': { defenses: [{ kind: 'Résistance majeure', damage: 'Glace' }, { kind: 'Vulnérabilité majeure', damage: 'Feu' }] },
  mecha: { defenses: [{ kind: 'Résistance majeure', damage: 'Physique' }, { kind: 'Résistance majeure', damage: 'Toxique' }, { kind: 'Vulnérabilité majeure', damage: 'Foudre' }] },
};

// Orthographes rencontrées dans les fiches existantes.
const RACE_ALIASES = {
  tiffelin: 'tieffelin', tieflin: 'tieffelin', tiefling: 'tieffelin', haleflin: 'halflin', halfelin: 'halflin',
  halfling: 'halflin', 'demi-orc': 'demi-orque', 'demi-orc-': 'demi-orque', 'half-orc': 'demi-orque',
  drakeid: 'drakeide', dragonborn: 'drakeide', 'mort-vivante': 'mort-vivant', sporelin: 'sporelins',
  'homme-poissons': 'homme-poisson', 'elfe-des-bois-': 'elfe-des-bois', 'haut-elfe-': 'haut-elfe',
  'race-bestiale-personnalisable': 'race-bestiale', bestial: 'race-bestiale', 'race-bestial': 'race-bestiale',
  centaur: 'centaure', 'demi-efle': 'demi-elfe', 'demi-elf': 'demi-elfe', 'elf-noir': 'elfe-noir', tiffeline: 'tieffelin',
};

export function slug(text) {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Race des règles correspondant au texte libre `identity.race`.
 * Retourne { race, exact } ou null. `exact: false` quand le texte commence par une race connue
 * suivie d'une précision (« Drakéide foudre », « Mort vivant Dhampire »).
 */
export function matchRace(text) {
  const key = slug(text);
  if (!key) return null;
  const id = RACE_ALIASES[key] ?? key;
  const exact = RACES.find(race => race.id === id);
  if (exact) return { race: exact, exact: true };
  const prefix = RACES.find(race => key.startsWith(race.id + '-'))
    ?? RACES.find(race => Object.entries(RACE_ALIASES).some(([alias, target]) => target === race.id && key.startsWith(alias + '-')));
  return prefix ? { race: prefix, exact: false } : null;
}
export const findRace = text => matchRace(text)?.race ?? null;

/** Sections du builder, dans l'ordre de la page. */
export const SECTIONS = [
  { id: 'identite', label: 'Identité', ready: true },
  { id: 'caracteristiques', label: 'Caractéristiques', ready: true },
  { id: 'derivees', label: 'Statistiques dérivées', ready: true },
  { id: 'competences', label: 'Compétences', ready: true },
  { id: 'traits', label: 'Race, traits et passifs', ready: true },
  { id: 'totem', label: 'Totem et capacités', ready: true },
  { id: 'equipement', label: 'Équipement', ready: true },
  { id: 'narratif', label: 'Aspects narratifs', ready: true },
  { id: 'synthese', label: 'Synthèse et validation', ready: true },
];

export const SUITS = [
  { id: 'heart', label: 'Cœur', glyph: '♥', red: true, theme: 'Soins, buffs et protection' },
  { id: 'diamond', label: 'Carreau', glyph: '♦', red: true, theme: 'Dégâts bruts et destruction' },
  { id: 'club', label: 'Trèfle', glyph: '♣', red: false, theme: 'Contrôle et manipulation' },
  { id: 'spade', label: 'Pique', glyph: '♠', red: false, theme: 'Magie particulière, subtilité et mobilité' },
];
/** Types d'usage les plus fréquents dans les fiches publiées (champ libre). */
export const USAGES = ['Action', 'Bonus action', 'Réaction', 'Action / Concentration', 'Bonus action / Concentration', 'Bonus action / Réaction'];
