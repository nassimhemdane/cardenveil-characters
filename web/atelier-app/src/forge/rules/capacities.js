// Capacités : coût et nombre de capacités connues.
// Règle : « Le coût d'une capacité est d'abord réduit de (caractéristique associée − 10). »
// Le coût total de la fiche = coût de base − réductions (incantation, couleur, éveil, maîtrise d'arme),
// comme l'affiche la fiche publiée (base − incantation = final, puis réductions E / C / A).
import { STATS } from '../reference/index.js';
import { integer } from './derive.js';

/** Caractéristique d'incantation lue dans le champ libre `incantation` (« Esprit », « esprit »…). */
export function incantationStat(text) {
  const key = String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  return STATS.find(stat => stat.id === key || stat.label.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase() === key) ?? null;
}

/**
 * Valeurs de coût calculables pour une capacité :
 * { incantation: { value, formula } | null, total: { value, formula } | null }.
 * null quand une donnée manque (pas de caractéristique reconnue, coût non numérique…).
 */
export function capacityCost(sheet, capacity) {
  const stat = incantationStat(capacity?.incantation);
  const score = stat ? integer(sheet?.stats?.[stat.id]) : null;
  const incantation = score === null ? null : { value: score - 10, formula: `${stat.label} − 10` };
  const cost = capacity?.cost ?? {};
  const parts = ['base', 'incantationReduction', 'colorReduction', 'awakeningReduction', 'weaponMasteryReduction'].map(key => integer(cost[key]));
  const total = parts.some(part => part === null) ? null : {
    value: parts[0] - parts.slice(1).reduce((sum, part) => sum + part, 0),
    formula: 'base − incantation − couleur − éveil − maîtrise d\'arme',
  };
  return { incantation, total };
}

/** Nombre de capacités connues et limite enregistrée dans la fiche. */
export function capacityReport(sheet) {
  const known = sheet?.capacities?.length ?? 0;
  const limit = integer(sheet?.abilityControls?.knownAbilities);
  const prepared = (sheet?.capacities ?? []).filter(capacity => capacity?.prepared === true).length;
  const issues = limit !== null && known > limit
    ? [{ code: 'capacities.limit', severity: 'warning', message: `${known} capacités pour ${limit} connues au maximum.` }]
    : [];
  return { known, limit, prepared, issues };
}
