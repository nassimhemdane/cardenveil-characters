// Import d'une fiche JSON dans un personnage existant, selon trois priorités.
// Fonctions pures : elles ne touchent ni au stockage ni à l'interface.
//
// - 'imported' : priorité au JSON. Toute valeur renseignée dans le JSON remplace l'existante ;
//                ce que le JSON laisse vide ou n'a pas est conservé.
// - 'replace'  : remplacement complet. La fiche devient exactement le JSON importé.
// - 'existing' : priorité à l'existant. Seuls les champs vides de la fiche sont complétés par le JSON.
//
// Les objets (identity, stats, skills…) sont fusionnés champ par champ. Les listes (capacités,
// armes, traits…) sont traitées comme un tout : une liste vide est un champ vide.
// Les métadonnées (id, dates, version) restent celles du personnage existant, sauf en remplacement.

export const MERGE_MODES = [
  { id: 'imported', label: 'Priorité au JSON', description: 'Les valeurs du JSON écrasent celles de la fiche. Ce que le JSON laisse vide est conservé.' },
  { id: 'replace', label: 'Remplacer entièrement', description: 'La fiche devient exactement le JSON importé. Tout le reste est supprimé.' },
  { id: 'existing', label: 'Priorité à l\'existant', description: 'Les valeurs de la fiche sont gardées. Le JSON complète seulement les champs vides.' },
];

const META = new Set(['schemaVersion', 'id', 'templateId', 'createdAt', 'updatedAt']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** Champ vide : absent, null, texte vide (ou seulement des balises/espaces), liste vide. */
export function isEmptyValue(value) {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function mergeInto(target, source, mode, depth) {
  for (const [key, incoming] of Object.entries(source)) {
    if (depth === 0 && META.has(key)) continue;
    const current = target[key];
    if (isObject(current) && isObject(incoming)) {
      mergeInto(current, incoming, mode, depth + 1);
      continue;
    }
    if (isEmptyValue(incoming)) continue;
    if (mode === 'imported' || isEmptyValue(current)) target[key] = clone(incoming);
  }
  return target;
}

/** Différences feuille à feuille entre deux fiches : [{ path, from, to }]. */
export function diffSheets(before, after, prefix = '') {
  const changes = [];
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const key of keys) {
    if (!prefix && (key === 'updatedAt')) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const a = before?.[key];
    const b = after?.[key];
    if (isObject(a) && isObject(b)) changes.push(...diffSheets(a, b, path));
    else if (!same(a, b)) changes.push({ path, from: a, to: b });
  }
  return changes;
}

/**
 * Fiche résultant de l'import, sans rien modifier des arguments.
 * Retourne { sheet, changes } où `changes` décrit chaque champ modifié.
 */
export function mergeSheets(existing, imported, mode) {
  if (!MERGE_MODES.some(item => item.id === mode)) throw new Error(`Mode d'import inconnu : ${mode}`);
  const sheet = mode === 'replace' ? clone(imported) : mergeInto(clone(existing), imported, mode, 0);
  return { sheet, changes: diffSheets(existing, sheet) };
}

/**
 * Import d'une fiche lue par parseImport ({ sheet, raw }) dans une fiche existante.
 * Les fusions n'utilisent que ce que contient réellement le fichier (`raw`) : les valeurs par défaut
 * ajoutées pour compléter un JSON partiel n'écrasent jamais rien. Le remplacement prend la fiche complète.
 */
export function mergeImport(existing, candidate, mode) {
  return mergeSheets(existing, mode === 'replace' ? candidate.sheet : candidate.raw ?? candidate.sheet, mode);
}
