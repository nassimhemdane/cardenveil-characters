// Aspects narratifs : 4 au total, au choix parmi les 8 aspects liés aux caractéristiques.
// Un aspect est choisi dès que son champ est renseigné (aucun champ dédié dans le format rpsheet).
import { ASPECTS } from '../reference/index.js';

export const ASPECT_LIMIT = 4;

export const isFilled = value => String(value ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== '';

export function aspectReport(sheet) {
  const chosen = ASPECTS.filter(aspect => isFilled(sheet?.narrative?.[aspect.id])).map(aspect => aspect.id);
  const issues = chosen.length > ASPECT_LIMIT
    ? [{ code: 'aspects.limit', severity: 'warning', message: `${chosen.length} aspects renseignés pour ${ASPECT_LIMIT} au total.` }]
    : [];
  return { chosen, count: chosen.length, remaining: ASPECT_LIMIT - chosen.length, issues };
}

/** Un aspect vide peut-il être rédigé ? Un aspect déjà renseigné reste toujours modifiable. */
export function canWriteAspect(sheet, aspectId, report = aspectReport(sheet)) {
  if (report.chosen.includes(aspectId) || report.count < ASPECT_LIMIT) return { ok: true, reason: '' };
  return { ok: false, reason: `Les ${ASPECT_LIMIT} aspects sont déjà choisis : videz-en un pour en choisir un autre.` };
}
