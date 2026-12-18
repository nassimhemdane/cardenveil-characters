// Import et export des fiches au format rpsheet.
import { SITE_CATALOG_KEYS, hasErrors, slugify, validateSheet, withDefaults } from './sheet.js';
import { isNpc, slugifyNpc, validateNpc, withNpcDefaults } from './npc.js';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const looksLikeSheet = value => isObject(value) && isObject(value.identity) && isObject(value.stats);

/**
 * Analyse le texte d'un fichier importé.
 * Accepte une fiche rpsheet, ou une liste de fiches (ex. data/characters.json du site).
 * Retourne { sheets: [{ sheet, raw, issues, notices, kind }], errors: [message] } ; `kind` vaut
 * 'character' (rpsheet) ou 'creature' (cardenveil-npc).
 * Une fiche dont la structure serait refusée par cardenveil-core n'est pas importée.
 */
export function parseImport(text, fileName = 'fichier') {
  let payload;
  try {
    payload = JSON.parse(String(text).replace(/^﻿/, ''));
  } catch (error) {
    return { sheets: [], errors: [`${fileName} n'est pas un JSON valide (${error.message}).`] };
  }
  const candidates = Array.isArray(payload) ? payload : [payload];
  if (!candidates.length) return { sheets: [], errors: [`${fileName} ne contient aucune fiche.`] };

  const sheets = [];
  const errors = [];
  candidates.forEach((candidate, index) => {
    const label = candidates.length > 1 ? `${fileName}, fiche ${index + 1}` : fileName;
    if (isNpc(candidate)) {
      const issues = validateNpc(candidate);
      if (hasErrors(issues)) {
        errors.push(`${candidate.identity?.nom || label} : créature refusée, structure invalide.\n` + issues.filter(issue => issue.severity === 'error').slice(0, 8).map(issue => `• ${issue.message}`).join('\n'));
        return;
      }
      sheets.push({ sheet: withNpcDefaults(candidate), raw: candidate, issues, notices: [], kind: 'creature' });
      return;
    }
    if (!looksLikeSheet(candidate)) {
      errors.push(`${label} : ce n'est pas une fiche de personnage rpsheet (objets « identity » et « stats » attendus).`);
      return;
    }
    const notices = [];
    const raw = { ...candidate };
    const siteKeys = SITE_CATALOG_KEYS.filter(key => key in raw);
    if (siteKeys.length) {
      siteKeys.forEach(key => delete raw[key]);
      notices.push(`Données propres au catalogue du site retirées : ${siteKeys.join(', ')}.`);
    }
    const issues = validateSheet(raw);
    if (hasErrors(issues)) {
      const name = raw.identity?.nom || label;
      errors.push(`${name} : fiche refusée, structure invalide.\n` +
        issues.filter(issue => issue.severity === 'error').slice(0, 8).map(issue => `• ${issue.message}`).join('\n'));
      return;
    }
    // `sheet` : fiche complète (valeurs par défaut ajoutées) ; `raw` : uniquement ce que contient le fichier.
    sheets.push({ sheet: withDefaults(raw), raw, issues, notices, kind: 'character' });
  });
  return { sheets, errors };
}

/** Lit un objet File du navigateur. */
export async function importFile(file) {
  return parseImport(await file.text(), file.name);
}

export function exportFileName(sheet) {
  if (isNpc(sheet)) return `${slugifyNpc(sheet.identity?.nom) || sheet.id || 'creature'}.npc.json`;
  return `${slugify(sheet.identity?.nom) || sheet.id || 'personnage'}.rpsheet.json`;
}

/** Texte JSON exporté : la fiche telle quelle, indentée comme les archives du core. */
export function serializeSheet(sheet) {
  return JSON.stringify(sheet, null, 2) + '\n';
}

/** Déclenche le téléchargement de la fiche dans le navigateur. */
export function downloadSheet(sheet) {
  const blob = new Blob([serializeSheet(sheet)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: exportFileName(sheet) });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
