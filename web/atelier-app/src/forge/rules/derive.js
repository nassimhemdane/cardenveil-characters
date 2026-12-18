// Règles de calcul de la Forge : fonctions pures, sans état, sans DOM.
// Seules les formules confirmées sont présentes. Tout arrondi se fait à l'entier inférieur
// (arbitrage du 18 décembre 2026, règle core `rules.rounding.floor`).
// Les bonus raciaux ne sont jamais appliqués automatiquement : ils sont proposés à part
// (racialCalculations) et écrits seulement quand l'utilisateur le demande.
import { RACE_MECHANICS, SKILLS, findRace } from '../reference/index.js';

const SOURCE_CREATION = 'Règles — Créer son personnage';
const SOURCE_ARBITRAGE = 'Arbitrage du 30 octobre 2026 (docs/confirmed-sheet-formulas.md)';
const SOURCE_EQUIPMENT = "Équipement — mêmes règles que l'Atelier (sheetEngine.computeDerived)";
const SLOTS = ['casque', 'plastron', 'gantelets', 'bottes', 'anneau', 'amulette', 'cape'];
/** « de Force », « d'Agilité »… pour composer les libellés. */
const OF_STAT = { force: 'de Force', agilite: "d'Agilité", esprit: "d'Esprit", social: 'de Social' };

import { integer, modifier } from './numbers.js';
import { garde, paradeModifier } from './equipment.js';
export { integer, modifier };

/**
 * Valeur d'un champ d'équipement : vide → 0, entier → entier, autre texte → null
 * (un « +1 vs feu » ne peut pas être additionné sans deviner).
 */
function gear(value) {
  if (value === undefined || value === null || String(value).trim() === '') return 0;
  return integer(value);
}

/** Somme d'un champ sur les 7 pièces d'équipement, ou null si une valeur n'est pas un entier. */
export function equipmentSum(sheet, field) {
  let total = 0;
  for (const slot of SLOTS) {
    const value = gear(sheet?.equipment?.[slot]?.[field]);
    if (value === null) return null;
    total += value;
  }
  return total;
}

const plus = (base, bonus) => (base === null || bonus === null ? null : base + bonus);

function stat(sheet, id) {
  return integer(sheet?.stats?.[id]);
}

/** Mod. de compétence : mod. de la caractéristique, doublé si la compétence est maîtrisée. */
export function skillModifier(sheet, skillId, statId) {
  const score = stat(sheet, statId);
  if (score === null) return null;
  return modifier(score) * (sheet?.skills?.[skillId]?.trained === true ? 2 : 1);
}

/**
 * Valeurs calculées. `inputs` : caractéristiques et compétences dont dépend la valeur.
 * `compute(sheet)` retourne un entier, ou null si une donnée nécessaire manque.
 */
export const DERIVED_RULES = [
  {
    id: 'character.health.max', path: 'derived.pvMax', label: 'PV max',
    formula: '60 + 5 × Force', source: SOURCE_CREATION, inputs: ['force'],
    compute: sheet => { const force = stat(sheet, 'force'); return force === null ? null : 60 + 5 * force; },
  },
  {
    id: 'character.movement', path: 'derived.mouvement', label: 'Mouvement', unit: 'm',
    formula: '5 + ⌊Agilité ÷ 2⌋ + vitesse des bottes', source: SOURCE_CREATION, inputs: ['agilite', 'equipment'],
    compute: sheet => { const agilite = stat(sheet, 'agilite'); return agilite === null ? null : plus(5 + Math.floor(agilite / 2), gear(sheet?.equipment?.bottes?.vitesse)); },
  },
  {
    id: 'character.initiative', path: 'derived.initiative', label: 'Initiative',
    formula: 'Agilité − 10 + initiative des gantelets', source: SOURCE_CREATION, inputs: ['agilite', 'equipment'],
    compute: sheet => { const agilite = stat(sheet, 'agilite'); return agilite === null ? null : plus(agilite - 10, gear(sheet?.equipment?.gantelets?.initiative)); },
  },
  {
    id: 'character.perception.passive', path: 'derived.perceptionPassive', label: 'Perception passive',
    formula: '10 + mod. de Perception', source: SOURCE_CREATION, inputs: ['esprit', 'perception'],
    compute: sheet => { const value = skillModifier(sheet, 'perception', 'esprit'); return value === null ? null : 10 + value; },
  },
  {
    id: 'character.willpower', path: 'derived.volonte', label: 'Volonté',
    formula: 'mod. de Résilience + volonté du casque', source: SOURCE_ARBITRAGE, inputs: ['force', 'resilience', 'equipment'],
    compute: sheet => { const value = skillModifier(sheet, 'resilience', 'force'); return value === null ? null : plus(value, gear(sheet?.equipment?.casque?.volonte)); },
  },
  {
    id: 'character.defense.deflection', path: 'defense.deflexion', label: 'Déflexion',
    formula: "somme des déflexions de l'équipement", source: SOURCE_EQUIPMENT, inputs: ['equipment'],
    compute: sheet => equipmentSum(sheet, 'deflexion'),
  },
  {
    id: 'character.defense.guard', path: 'defense.gardeBonus', label: 'Garde',
    formula: 'somme des dés ÷ 2 des armes de mêlée en main', source: SOURCE_EQUIPMENT, inputs: ['equipment'],
    compute: sheet => garde(sheet),
  },
  {
    id: 'character.defense.parade_modifier', path: 'defense.bonus', label: 'Bonus de parade',
    formula: "mod. d'Agilité ; Force avec un bouclier ; Force + Agilité avec une épée droite", source: SOURCE_EQUIPMENT, inputs: ['force', 'agilite', 'equipment'],
    compute: sheet => paradeModifier(sheet),
  },
  {
    id: 'character.defense.parade', path: 'defense.parade', label: 'Parade',
    formula: 'déflexion + garde + bonus de parade', source: SOURCE_EQUIPMENT, inputs: ['force', 'agilite', 'equipment'],
    compute: sheet => { const parts = [equipmentSum(sheet, 'deflexion'), garde(sheet), paradeModifier(sheet)]; return parts.some(part => part === null) ? null : parts.reduce((a, b) => a + b, 0); },
  },
  {
    id: 'character.defense.armor', path: 'defense.armure', label: 'Armure',
    formula: "armure de l'équipement (plastron)", source: SOURCE_EQUIPMENT, inputs: ['equipment'],
    compute: sheet => equipmentSum(sheet, 'armure'),
  },
  {
    id: 'character.channeling', path: 'derived.canalisation', label: 'Canalisation',
    formula: 'mod. d\'Esprit', source: SOURCE_ARBITRAGE, inputs: ['esprit'],
    compute: sheet => { const esprit = stat(sheet, 'esprit'); return esprit === null ? null : modifier(esprit); },
  },
  {
    id: 'character.abilities.known', path: 'abilityControls.knownAbilities', label: 'Capacités connues (max.)',
    formula: '⌊Esprit ÷ 2⌋ + 1', source: SOURCE_CREATION, inputs: ['esprit'],
    compute: sheet => { const esprit = stat(sheet, 'esprit'); return esprit === null ? null : Math.floor(esprit / 2) + 1; },
  },
  ...['force', 'agilite', 'esprit', 'social'].map(id => ({
    id: `character.tokens.${id}`, path: `resources.tokens.${id}`, label: `Tokens ${OF_STAT[id]}`,
    formula: `max(0, 1 + mod. ${OF_STAT[id]})`,
    source: SOURCE_CREATION, inputs: [id], group: 'tokens',
    compute: sheet => { const score = stat(sheet, id); return score === null ? null : Math.max(0, 1 + modifier(score)); },
  })),
];

// Bonus de chaque compétence (champ `skills.<id>.bonus`) : mod. de la caractéristique, doublé si maîtrisée.
for (const skill of SKILLS) {
  DERIVED_RULES.push({
    id: `character.skill.${skill.id}`, path: `skills.${skill.id}.bonus`, label: skill.label,
    formula: `mod. ${OF_STAT[skill.stat]}, × 2 si maîtrisée`,
    source: SOURCE_CREATION, inputs: [skill.stat, skill.id], group: 'skills',
    compute: sheet => skillModifier(sheet, skill.id, skill.stat),
  });
}

/** Bonus racial portant sur une valeur calculée, pour la race reconnue de la fiche. */
export function racialBonus(sheet, path) {
  const race = findRace(sheet?.identity?.race);
  const bonus = race && RACE_MECHANICS[race.id]?.bonuses?.find(item => item.path === path);
  return bonus ? { ...bonus, race } : null;
}

export function readPath(sheet, path) {
  return path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), sheet);
}

/**
 * Compare chaque valeur calculée à la valeur enregistrée dans la fiche.
 * status : 'match' | 'racial' (conforme, bonus racial inclus) | 'differs' | 'empty' (rien de saisi)
 *          | 'unavailable' (calcul impossible).
 * `racial` : { value, label, effect, race } si la race reconnue modifie cette valeur.
 * Rien n'est écrit : c'est l'utilisateur qui applique un calcul.
 */
export function derive(sheet) {
  return DERIVED_RULES.map(rule => {
    const stored = readPath(sheet, rule.path);
    const computed = rule.compute(sheet);
    const bonus = computed === null ? null : racialBonus(sheet, rule.path);
    const racialValue = bonus ? bonus.apply(computed, sheet) : null;
    const racial = racialValue === null || racialValue === undefined ? null : { value: racialValue, label: bonus.label, effect: bonus.effect, race: bonus.race };
    const storedNumber = integer(stored);
    let status;
    if (computed === null) status = 'unavailable';
    else if (stored === '' || stored === undefined || stored === null) status = 'empty';
    else if (storedNumber === computed) status = 'match';
    else if (racial && storedNumber === racial.value) status = 'racial';
    else status = 'differs';
    return { rule, stored, computed, racial, status };
  });
}

/** Changements à écrire pour appliquer les bonus raciaux de la race reconnue (bouton dédié). */
export function racialCalculations(sheet) {
  return derive(sheet)
    .filter(entry => entry.racial && integer(entry.stored) !== entry.racial.value)
    .map(entry => ({ path: entry.rule.path, value: entry.racial.value, label: entry.rule.label, effect: entry.racial.effect, from: entry.stored }));
}

/** Changements à écrire pour appliquer les calculs qui diffèrent de la fiche (ou la complètent). */
export function pendingCalculations(sheet) {
  return derive(sheet)
    .filter(entry => entry.status === 'differs' || entry.status === 'empty')
    .map(entry => ({ path: entry.rule.path, value: entry.computed, label: entry.rule.label, from: entry.stored }));
}
