// Nombres : partagé par les règles (évite les imports circulaires).

/** Modificateur : ⌊(score − 10) ÷ 2⌋ (règle core `character.stats.modifier`). */
export const modifier = score => Math.floor((score - 10) / 2);

/** Valeur entière lue dans la fiche, ou null si le champ n'est pas un entier. */
export function integer(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\s*[+-]?\d+\s*$/.test(value)) return Number.parseInt(value, 10);
  return null;
}

/** Texte normalisé pour les comparaisons : minuscules, sans accents. */
export const plain = text => String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
