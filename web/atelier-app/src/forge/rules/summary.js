// Synthèse : ce qui manque pour terminer le personnage et ce qui s'écarte des règles de création.
// Rien n'est bloquant : la validation reste une décision de l'utilisateur.
import { findRace } from '../reference/index.js';
import { derive } from './derive.js';
import { diagnoseStats } from './diagnose.js';
import { skillReport } from './skills.js';
import { capacityReport } from './capacities.js';
import { ASPECT_LIMIT, aspectReport, isFilled } from './narrative.js';

/** Liste de contrôle : [{ id, section, label, done, detail }]. */
export function checklist(sheet) {
  const stats = diagnoseStats(sheet);
  const skills = skillReport(sheet);
  const capacities = capacityReport(sheet);
  const aspects = aspectReport(sheet);
  const race = findRace(sheet?.identity?.race);
  return [
    { id: 'name', section: 'identite', label: 'Nom', done: isFilled(sheet?.identity?.nom) },
    { id: 'race', section: 'identite', label: 'Race des règles', done: Boolean(race), detail: race ? race.label : (isFilled(sheet?.identity?.race) ? `« ${sheet.identity.race} » non reconnue` : '') },
    { id: 'stats', section: 'caracteristiques', label: 'Répartition des 52 points', done: stats.remaining === 0, detail: `${stats.total} / 52` },
    { id: 'skills', section: 'competences', label: `${skills.budget} maîtrises`, done: skills.trained === skills.budget, detail: `${skills.trained} / ${skills.budget}` },
    { id: 'totem', section: 'totem', label: 'Totem', done: isFilled(sheet?.totem?.nom) || isFilled(sheet?.totem?.description) },
    { id: 'capacities', section: 'totem', label: 'Capacités', done: capacities.known > 0, detail: capacities.limit !== null ? `${capacities.known} / ${capacities.limit}` : `${capacities.known}` },
    { id: 'background', section: 'narratif', label: 'Background', done: isFilled(sheet?.narrative?.background) },
    { id: 'goal', section: 'narratif', label: 'Goal', done: isFilled(sheet?.narrative?.objectif) },
    { id: 'aspects', section: 'narratif', label: `${ASPECT_LIMIT} aspects`, done: aspects.count === ASPECT_LIMIT, detail: `${aspects.count} / ${ASPECT_LIMIT}` },
  ];
}

/** Écarts aux règles, toutes sections confondues : [{ section, severity, message }]. */
export function deviations(sheet) {
  const mismatched = derive(sheet).filter(entry => entry.status === 'differs');
  const derivedIssues = mismatched.length
    ? [{ code: 'derived.differs', severity: 'warning', message: `${mismatched.length} valeur${mismatched.length > 1 ? 's diffèrent' : ' diffère'} du calcul : ${mismatched.slice(0, 6).map(entry => entry.rule.label).join(', ')}${mismatched.length > 6 ? '…' : ''}.` }]
    : [];
  return [
    ...diagnoseStats(sheet).issues.map(issue => ({ ...issue, section: 'caracteristiques' })),
    ...derivedIssues.map(issue => ({ ...issue, section: 'derivees' })),
    ...skillReport(sheet).issues.map(issue => ({ ...issue, section: 'competences' })),
    ...capacityReport(sheet).issues.map(issue => ({ ...issue, section: 'totem' })),
    ...aspectReport(sheet).issues.map(issue => ({ ...issue, section: 'narratif' })),
  ];
}
