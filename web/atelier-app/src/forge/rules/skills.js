// Maîtrises de compétences — règles de création (arbitrage du 18 décembre 2026) :
// - « 4 compétences » = 4 maîtrises ;
// - une caractéristique ne peut pas avoir plus de maîtrises que son modificateur (mod. ≤ 0 → aucune) ;
// - les maîtrises supplémentaires de la race (Humain +2, Demi-Elfe +1) peuvent dépasser ce plafond.
import { RACE_MECHANICS, SKILLS, STATS, findRace, statLabel } from '../reference/index.js';
import { integer, modifier } from './derive.js';

export const SKILL_BUDGET = 4;

/** État des maîtrises de la fiche, par caractéristique et au total. */
export function skillReport(sheet) {
  const race = findRace(sheet?.identity?.race);
  const extra = RACE_MECHANICS[race?.id]?.extraSkills ?? 0;
  const groups = STATS.map(stat => {
    const score = integer(sheet?.stats?.[stat.id]);
    const cap = score === null ? null : Math.max(0, modifier(score));
    const skills = SKILLS.filter(skill => skill.stat === stat.id);
    const trained = skills.filter(skill => sheet?.skills?.[skill.id]?.trained === true).length;
    return { stat: stat.id, cap, trained, overflow: cap === null ? 0 : Math.max(0, trained - cap), skills };
  });
  const trained = groups.reduce((sum, group) => sum + group.trained, 0);
  const overflow = groups.reduce((sum, group) => sum + group.overflow, 0);
  const budget = SKILL_BUDGET + extra;

  const issues = [];
  if (trained > budget) {
    issues.push({ code: 'skills.budget', severity: 'warning', message: `${trained} maîtrises pour ${budget} autorisées à la création.` });
  }
  if (overflow > extra) {
    for (const group of groups.filter(item => item.overflow > 0)) {
      issues.push({
        code: 'skills.cap', severity: 'warning', stat: group.stat,
        message: `${statLabel(group.stat)} : ${group.trained} maîtrise${group.trained > 1 ? 's' : ''} pour un plafond de ${group.cap} (modificateur)${extra ? `, au-delà des ${extra} maîtrise${extra > 1 ? 's' : ''} raciale${extra > 1 ? 's' : ''}` : ''}.`,
      });
    }
  }
  return { race, extra, budget, trained, overflow, remaining: budget - trained, groups, issues };
}

/**
 * Une compétence peut-elle être maîtrisée maintenant ? Retirer une maîtrise est toujours possible.
 * Retourne { ok, reason }.
 */
export function canTrain(sheet, skillId, report = skillReport(sheet)) {
  if (sheet?.skills?.[skillId]?.trained === true) return { ok: true, reason: '' };
  const skill = SKILLS.find(item => item.id === skillId);
  const group = report.groups.find(item => item.stat === skill?.stat);
  if (!skill || !group) return { ok: false, reason: 'Compétence inconnue.' };
  if (group.cap === null) return { ok: false, reason: `${statLabel(group.stat)} n'est pas un nombre.` };
  if (report.trained >= report.budget) {
    return { ok: false, reason: `Les ${report.budget} maîtrises de création sont déjà choisies.` };
  }
  const exceedsCap = group.trained + 1 > group.cap;
  if (exceedsCap && report.overflow + 1 > report.extra) {
    const cap = group.cap === 0 ? `aucune maîtrise possible (mod. ${modifier(integer(sheet.stats[group.stat]))})` : `${group.cap} maîtrise${group.cap > 1 ? 's' : ''} au plus (mod. +${group.cap})`;
    return {
      ok: false,
      reason: `Plafond ${group.stat === 'agilite' || group.stat === 'esprit' ? 'd\'' : 'de '}${statLabel(group.stat)} : ${cap}${report.extra ? `, maîtrises raciales déjà utilisées` : ''}.`,
    };
  }
  return { ok: true, reason: exceedsCap ? `Utilise une maîtrise raciale (${report.race.label}).` : '' };
}
