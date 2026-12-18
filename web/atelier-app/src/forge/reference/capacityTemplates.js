// Modèles de capacités par archétype « fluide ».
//
// Un archétype est la combinaison des caractéristiques dominantes du personnage : une seule
// (« Esprit »), deux ordonnées (« Esprit → Agilité ») ou trois équilibrées (« Agilité · Esprit ·
// Social »). Pour chaque archétype, huit capacités types, décrites de façon volontairement abstraite
// (« X dégâts de base en zone »), respectent les contraintes de construction :
//   2 ♦, 2 ♣, 2 ♥, 2 ♠ · au moins 2 bonus actions et 1 réaction · un contrôle dur · une capacité avec
//   concentration · une réaction qui protège d'une attaque · de la mobilité · un renforcement · une
//   capacité « signature » qui sort du lot.
// Les coûts par défaut sont les coûts médians de la banque des capacités publiées (couleur × type
// d'action) ; les pictogrammes par défaut sont choisis à la main parmi ceux du site.
import bank from './capacity-bank.generated.json' with { type: 'json' };
import { STATS, statLabel } from './index.js';
import { blankItem } from '../model/sheet.js';
import { integer } from '../rules/numbers.js';

export const CAPACITY_BANK = bank;
const DOMINANCE_GAP = 4;

const ORDER = STATS.map(stat => stat.id);
const ofStat = { force: 'de Force', agilite: "d'Agilité", esprit: "d'Esprit", social: 'de Social' };

/** Les 20 archétypes : 4 simples, 12 doubles ordonnés, 4 triples équilibrés. */
export const ARCHETYPES = [
  ...ORDER.map(primary => ({ id: primary, kind: 1, stats: [primary] })),
  ...ORDER.flatMap(primary => ORDER.filter(secondary => secondary !== primary).map(secondary => ({ id: `${primary}-${secondary}`, kind: 2, stats: [primary, secondary] }))),
  ...ORDER.map(dump => ({ id: ORDER.filter(stat => stat !== dump).join('-'), kind: 3, stats: ORDER.filter(stat => stat !== dump) })),
].map(archetype => ({
  ...archetype,
  label: archetype.kind === 3 ? archetype.stats.map(statLabel).join(' · ') : archetype.stats.map(statLabel).join(' → '),
  description: archetype.kind === 1
    ? `Tout en ${statLabel(archetype.stats[0])} : une seule caractéristique porte le personnage.`
    : archetype.kind === 2
      ? `${statLabel(archetype.stats[0])} en principal, ${statLabel(archetype.stats[1])} en secondaire, le reste sacrifié.`
      : `Trois caractéristiques équilibrées, la quatrième sacrifiée.`,
  published: bank.profiles[archetype.id] ?? 0,
}));

export const findArchetype = id => ARCHETYPES.find(archetype => archetype.id === id) ?? null;

/**
 * Archétype déduit des caractéristiques (même règle que l'analyse de la banque : une caractéristique
 * domine la suivante d'au moins 4 points). Retourne null si les scores ne se distinguent pas.
 */
export function detectArchetype(sheet) {
  const scores = ORDER.map(id => [integer(sheet?.stats?.[id]), id]);
  if (scores.some(([score]) => score === null)) return null;
  const ordered = [...scores].sort((a, b) => b[0] - a[0] || ORDER.indexOf(a[1]) - ORDER.indexOf(b[1]));
  const values = ordered.map(([score]) => score);
  const ids = ordered.map(([, id]) => id);
  if (values[0] - values[1] >= DOMINANCE_GAP) return findArchetype(ids[0]);
  if (values[1] - values[2] >= DOMINANCE_GAP) return findArchetype(`${ids[0]}-${ids[1]}`);
  if (values[2] - values[3] >= DOMINANCE_GAP) return findArchetype(ids.slice(0, 3).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('-'));
  return null;
}

/**
 * Les huit genres de capacités. `role` : quelle caractéristique de l'archétype porte l'incantation
 * (principale, secondaire, tertiaire ; repli sur la précédente si absente).
 * `text` : la description abstraite ; `angle` : la nuance selon la caractéristique d'incantation.
 */
export const KINDS = [
  {
    id: 'zone-damage', name: 'Frappe de zone', color: 'diamond', usage: 'Action', role: 'primary', picto: 'lorc--mine-explosion',
    value: 'X dégâts de base', save: 'Acrobaties (moitié des dégâts)', bankRole: 'zone',
    text: 'X dégâts de base à chaque créature dans une zone d\'effet.',
    angle: {
      force: 'La zone part de vous : frappe au sol, onde de choc.',
      agilite: 'La zone suit votre mouvement : enchaînement, trajectoire.',
      esprit: 'La zone est projetée à distance : élément, énergie.',
      social: 'La zone naît d\'un cri, d\'un ordre ou d\'une présence.',
    },
    tip: 'Votre dégât de zone principal. Comptez un coût élevé (♦ Action) et une sauvegarde pour la moitié des dégâts.',
  },
  {
    id: 'focused-strike', name: 'Frappe ciblée', color: 'diamond', usage: 'Bonus action', role: 'primary', picto: 'delapouite--eye-target',
    value: 'X dégâts de base', save: '', bankRole: 'damage',
    text: 'X dégâts de base à une seule cible, plus un effet mineur (marque, saignement, recul…).',
    angle: {
      force: 'Coup brutal : l\'effet mineur repousse ou déséquilibre.',
      agilite: 'Frappe précise : l\'effet mineur marque la cible pour vos alliés.',
      esprit: 'Trait ciblé : l\'effet mineur est élémentaire (brûlure, gel…).',
      social: 'Parole qui blesse : l\'effet mineur démoralise.',
    },
    tip: 'Une bonus action de dégâts : moins chère que la frappe de zone, à combiner avec une attaque de base.',
  },
  {
    id: 'hard-control', name: 'Contrôle dur', color: 'club', usage: 'Action', role: 'primary', picto: 'lorc--crossed-chains',
    value: '', bankRole: 'hard-control',
    text: 'Une cible est immobilisée ou étourdie jusqu\'à la fin de son prochain tour. Une sauvegarde réussie annule l\'effet.',
    angle: {
      force: 'Plaquage, étreinte : sauvegarde d\'Athlétisme.', agilite: 'Entrave, filet : sauvegarde d\'Acrobaties.',
      esprit: 'Gel, paralysie mentale : sauvegarde d\'Arcanes.', social: 'Injonction, terreur : sauvegarde de Perspicacité.',
    },
    saveBy: { force: 'Athlétisme (aucun effet)', agilite: 'Acrobaties (aucun effet)', esprit: 'Arcanes (aucun effet)', social: 'Perspicacité (aucun effet)' },
    tip: 'Le contrôle dur retire un tour à un ennemi : c\'est ce qui fait gagner un combat. Prévoyez toujours une sauvegarde.',
  },
  {
    id: 'zone-control', name: 'Emprise persistante', color: 'club', usage: 'Action / Concentration', role: 'secondary', picto: 'lorc--curling-vines',
    value: '', bankRole: 'concentration',
    text: 'Tant que vous maintenez votre concentration, une zone gêne les créatures qui y entrent ou y commencent leur tour : terrain difficile, désavantage ou dégâts légers.',
    angle: {
      force: 'Zone brisée, débris : les créatures y sont ralenties.', agilite: 'Zone piégée : les créatures y ont désavantage.',
      esprit: 'Zone élémentaire : les créatures y subissent des dégâts légers.', social: 'Zone d\'influence : les ennemis y hésitent et perdent leur réaction.',
    },
    tip: 'Une seule concentration à la fois : cette capacité tient tant que vous ne subissez pas de dégâts trop importants. Elle contrôle l\'espace sur plusieurs rounds.',
  },
  {
    id: 'protective-reaction', name: 'Réaction protectrice', color: 'heart', usage: 'Réaction', role: 'secondary', picto: 'delapouite--barrier',
    value: 'Réduction de moitié ou annulation', bankRole: 'protection',
    text: 'En réaction à une attaque contre vous ou un allié à portée, réduisez ses dégâts de moitié ; avec un surcoût, annulez-la entièrement.',
    angle: {
      force: 'Vous encaissez ou bloquez le coup.', agilite: 'Vous esquivez ou déviez l\'attaque.',
      esprit: 'Une barrière absorbe l\'attaque.', social: 'Un allié s\'interpose ou l\'assaillant hésite.',
    },
    tip: 'La réaction qui protège est votre assurance-vie : gardez toujours une carte ♥ pour elle.',
  },
  {
    id: 'buff', name: 'Renforcement', color: 'heart', usage: 'Bonus action', role: 'tertiary', picto: 'lorc--aura',
    value: '+1 avantage ou + Mod. aux dégâts', bankRole: 'buff',
    text: 'Jusqu\'à la fin du round suivant, vous ou un allié gagnez un avantage : jets, dégâts, armure ou mouvement.',
    angle: {
      force: 'Vigueur : armure ou dégâts.', agilite: 'Élan : mouvement ou initiative.',
      esprit: 'Clairvoyance : avantage aux jets.', social: 'Encouragement : l\'allié gagne l\'avantage.',
    },
    tip: 'Un renforcement en bonus action se joue avant votre attaque du tour. Les ♥ servent aux soins, buffs et protections.',
  },
  {
    id: 'mobility', name: 'Mobilité', color: 'spade', usage: 'Bonus action', role: 'secondary', picto: 'lorc--teleport',
    value: 'Déplacement', bankRole: 'mobility',
    text: 'Déplacez-vous d\'une distance significative sans provoquer d\'attaque d\'opportunité, puis effectuez une action mineure.',
    angle: {
      force: 'Charge ou bond : vous finissez au contact.', agilite: 'Glissade, pas de côté : vous finissez hors de portée.',
      esprit: 'Téléportation courte : vous ignorez les obstacles.', social: 'Vous échangez votre position avec un allié.',
    },
    tip: 'La mobilité évite les attaques d\'opportunité et place le personnage : indispensable, même pour un lanceur de sorts.',
  },
  {
    id: 'signature', name: 'Capacité signature', color: 'spade', usage: 'Action', role: 'primary', picto: 'lorc--extraction-orb',
    value: '', bankRole: 'special',
    text: 'Un effet qui sort de l\'ordinaire et interagit avec votre Totem ou avec les cartes : pioche, échange, blocage ou cristallisation.',
    angle: {
      force: 'La puissance brute se convertit en cartes ou en tokens.', agilite: 'Le tempo : agir hors de votre tour ou rejouer une carte.',
      esprit: 'La magie altère les règles : couleur, valeur ou enseigne d\'une carte.', social: 'Le groupe : échanger, donner ou copier une carte avec un allié.',
    },
    tip: 'La capacité signature est celle qu\'on retient. Reliez-la au Totem : le Totem donne la mécanique, cette capacité l\'exploite.',
  },
];

const ROLE_INDEX = { primary: 0, secondary: 1, tertiary: 2 };

/** Caractéristique d'incantation d'un genre pour un archétype (repli vers la précédente). */
export function incantationFor(kind, archetype) {
  const index = Math.min(ROLE_INDEX[kind.role], archetype.stats.length - 1);
  return archetype.stats[index];
}

const usageKey = usage => (/réaction/i.test(usage) ? 'reaction' : /bonus/i.test(usage) ? 'bonus' : 'action');

/** Coût de base par défaut : médiane de la banque pour couleur × type d'action. */
export function defaultBaseCost(kind) {
  const entry = bank.costs.byColorUsage[`${kind.color}/${usageKey(kind.usage)}`] ?? bank.costs.byColor[kind.color];
  return entry ? Math.round(entry.median) : 14;
}

/** Les huit modèles d'un archétype, prêts à entrer dans `capacities` (sans image : voir pictos.js). */
export function generateTemplates(sheet, archetype) {
  return KINDS.map(kind => {
    const stat = incantationFor(kind, archetype);
    const score = integer(sheet?.stats?.[stat]);
    const capacity = blankItem('capacities');
    capacity.name = kind.name;
    capacity.usage = kind.usage;
    capacity.incantation = statLabel(stat);
    capacity.description = `${kind.text} ${kind.angle[stat]}`;
    capacity.value.main = kind.value;
    capacity.save = kind.saveBy?.[stat] ?? kind.save ?? '';
    capacity.cost.color = kind.color;
    capacity.cost.base = defaultBaseCost(kind);
    capacity.cost.incantationReduction = score === null ? 0 : score - 10;
    capacity.cost.total = capacity.cost.base - capacity.cost.incantationReduction;
    return { capacity, kind, stat };
  });
}

/** Exemples réels de la banque pour un genre (nom, personnage, extrait). */
export function bankExamples(kind, limit = 3) {
  const key = `${kind.bankRole}/${usageKey(kind.usage)}`;
  const list = bank.examples[key] ?? Object.entries(bank.examples).find(([name]) => name.startsWith(`${kind.bankRole}/`))?.[1] ?? [];
  return list.slice(0, limit);
}

export const describeStat = stat => ofStat[stat] ?? stat;
