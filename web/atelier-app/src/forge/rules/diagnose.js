// Diagnostics des règles de création : informatifs, jamais bloquants.
// Un personnage en campagne peut légitimement s'en écarter (progression, objets…).
import { STATS } from '../reference/index.js';
import { integer } from './derive.js';

export const CREATION = Object.freeze({ budget: 52, min: 0, max: 18, malusBelow: 6 });

/** Nombre de malus permanents : 1 par tranche de 2 points sous 6, arrondi inférieur. */
export const malusCount = score => (score < CREATION.malusBelow ? Math.floor((CREATION.malusBelow - score) / 2) : 0);

/** Répartition des caractéristiques. Retourne { total, remaining, issues: [{ code, severity, stat?, message }] }. */
export function diagnoseStats(sheet) {
  const issues = [];
  let total = 0;
  for (const { id, label } of STATS) {
    const score = integer(sheet?.stats?.[id]);
    if (score === null) {
      issues.push({ code: 'stats.invalid', severity: 'error', stat: id, message: `${label} : valeur non numérique.` });
      continue;
    }
    total += score;
    if (score < CREATION.min || score > CREATION.max) {
      issues.push({ code: 'stats.range', severity: 'warning', stat: id, message: `${label} ${score} : à la création, une caractéristique est comprise entre ${CREATION.min} et ${CREATION.max}.` });
    }
    if (score % 2 !== 0) {
      issues.push({ code: 'stats.even', severity: 'warning', stat: id, message: `${label} ${score} : à la création, une caractéristique doit être paire.` });
    }
    const malus = malusCount(score);
    if (malus) {
      issues.push({ code: 'stats.malus', severity: 'info', stat: id, message: `${label} ${score} : ${malus} malus permanent${malus > 1 ? 's' : ''} à tirer (table des malus de ${label}).` });
    }
  }
  if (total !== CREATION.budget) {
    const gap = CREATION.budget - total;
    issues.unshift({
      code: 'stats.budget', severity: 'warning',
      message: gap > 0 ? `${gap} point${gap > 1 ? 's' : ''} restant${gap > 1 ? 's' : ''} à répartir sur ${CREATION.budget}.` : `${-gap} point${gap < -1 ? 's' : ''} de plus que les ${CREATION.budget} de la création.`,
    });
  }
  return { total, remaining: CREATION.budget - total, issues };
}
