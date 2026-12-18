// Synchronisation : tout ce que la Forge sait calculer, écrit dans la fiche en une fois.
// - Bonus de compétence : copies du calcul, réécrits automatiquement à chaque modification.
// - Le reste (statistiques dérivées, équipement, bonus raciaux, coûts des capacités) : seulement
//   quand l'utilisateur appuie sur « Synchroniser ».
import { derive, integer, pendingCalculations, racialCalculations, readPath } from './derive.js';
import { capacityCost } from './capacities.js';
import { syncItems } from './equipment.js';
import { normalizeNpc } from './npc.js';

function setPath(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((node, key) => node[key], target)[last] = value;
}

/** Bonus de compétence à réécrire pour qu'ils suivent le calcul (appliqué automatiquement). */
export function skillBonusChanges(sheet) {
  return derive(sheet)
    .filter(entry => entry.rule.group === 'skills' && entry.computed !== null && integer(entry.stored) !== entry.computed)
    .map(entry => ({ path: entry.rule.path, value: entry.computed }));
}

/** Applique en place les bonus de compétence (crochet de modification du store). */
export function syncSkillBonuses(sheet) {
  for (const change of skillBonusChanges(sheet)) setPath(sheet, change.path, change.value);
  return sheet;
}

/** Tout ce qui suit automatiquement une modification : bonus de compétence, emplacements d'équipement. */
export function normalizeSheet(sheet, kind = 'character') {
  if (kind === 'creature') return normalizeNpc(sheet);
  syncItems(sheet);
  return syncSkillBonuses(sheet);
}

/**
 * Toutes les valeurs que « Synchroniser » écrirait, dans l'ordre d'application :
 * calculs de base, puis bonus raciaux (qui les remplacent), puis coûts des capacités
 * (réduction d'incantation d'abord, total ensuite). Retourne [{ path, value, from, label }].
 */
export function synchronization(sheet) {
  // Copie simple : la fiche reçue peut être un objet réactif Svelte, que structuredClone refuse.
  const working = JSON.parse(JSON.stringify(sheet));
  const changes = new Map();
  const write = ({ path, value, label }) => {
    if (value === null || value === undefined) return;
    const from = readPath(sheet, path);
    setPath(working, path, value);
    if (integer(from) === value && typeof from === 'number') changes.delete(path);
    else changes.set(path, { path, value, from, label });
  };

  pendingCalculations(working).forEach(write);
  racialCalculations(working).forEach(write);
  (working.capacities ?? []).forEach((capacity, index) => {
    const name = capacity?.name?.trim() || `capacité ${index + 1}`;
    const { incantation } = capacityCost(working, capacity);
    if (incantation && integer(capacity.cost?.incantationReduction) !== incantation.value) {
      write({ path: `capacities.${index}.cost.incantationReduction`, value: incantation.value, label: `${name} : incantation` });
    }
    const { total } = capacityCost(working, working.capacities[index]);
    if (total && integer(capacity.cost?.total) !== total.value) {
      write({ path: `capacities.${index}.cost.total`, value: total.value, label: `${name} : coût total` });
    }
  });
  return [...changes.values()];
}
