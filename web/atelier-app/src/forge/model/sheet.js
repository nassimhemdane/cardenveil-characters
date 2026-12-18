// Fiche rpsheet : création, normalisation et validation structurelle.
// Le contrat (fiche vierge + types) est généré depuis cardenveil-core par
// scripts/export_forge_schema.py : aucune définition du format n'est écrite à la main ici.
import contract from './rpsheet.contract.json' with { type: 'json' };

export const BLANK_SHEET = Object.freeze(contract.blank);
export const SHEET_SCHEMA = contract.schema;
/** Élément vierge de chaque liste d'objets (capacities, weapons, feats…), tel que l'écrit le core. */
export const BLANK_ITEMS = Object.freeze(contract.items);
export const blankItem = list => structuredClone(contract.items[list]);

/** Clés ajoutées par le build du catalogue (web/build.py), absentes du contrat rpsheet. */
export const SITE_CATALOG_KEYS = ['catalog', 'download', 'printUrl', 'pageUrl'];

const clone = value => structuredClone(value);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function slugify(text) {
  return String(text ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function shortId(random = Math.random) {
  return Array.from({ length: 6 }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(random() * 36)]).join('');
}

/** Nouvelle fiche vierge, identique à `Character(id=...)` du core. */
export function createSheet({ name = '', now = new Date().toISOString(), random = Math.random } = {}) {
  const sheet = clone(BLANK_SHEET);
  sheet.id = `${slugify(name) || 'personnage'}-${shortId(random)}`;
  sheet.createdAt = now;
  sheet.updatedAt = now;
  sheet.identity.nom = name;
  return sheet;
}

/**
 * Complète une fiche avec les valeurs par défaut du contrat, sans rien retirer :
 * les clés inconnues et les valeurs existantes sont conservées telles quelles.
 */
export function withDefaults(sheet, defaults = BLANK_SHEET) {
  const result = clone(sheet);
  (function fill(target, source) {
    for (const [key, value] of Object.entries(source)) {
      if (!(key in target)) target[key] = clone(value);
      else if (isObject(value) && isObject(target[key])) fill(target[key], value);
    }
  })(result, defaults);
  return result;
}

const SCALAR_LABELS = { str: 'texte', int: 'nombre entier', float: 'nombre', bool: 'vrai/faux', null: 'vide (null)' };

function typeLabel(node) {
  if (node.kind === 'scalar') return SCALAR_LABELS[node.type];
  if (node.kind === 'list') return 'liste';
  if (node.kind === 'object') return 'objet';
  if (node.kind === 'union') return node.of.map(typeLabel).join(' ou ');
  return 'valeur';
}

function describeValue(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'une liste';
  if (typeof value === 'object') return 'un objet';
  if (typeof value === 'string') return `le texte « ${value.length > 24 ? value.slice(0, 24) + '…' : value} »`;
  if (typeof value === 'boolean') return value ? 'vrai' : 'faux';
  return String(value);
}

function matchesScalar(type, value) {
  switch (type) {
    case 'str': return typeof value === 'string';
    case 'int': return Number.isInteger(value);
    case 'float': return typeof value === 'number' && !Number.isInteger(value);
    case 'bool': return typeof value === 'boolean';
    case 'null': return value === null;
    default: return false;
  }
}

/**
 * Validation structurelle calquée sur le désérialiseur strict de cardenveil-core.
 * - error   : le core refuserait la fiche (type incorrect, champ obligatoire absent) ;
 * - warning : clé inconnue du core, conservée par la Forge mais non chargeable en Python.
 */
export function validateSheet(sheet, schema = SHEET_SCHEMA) {
  const issues = [];
  const push = (severity, code, path, message) => issues.push({ severity, code, path, message });

  (function walk(node, value, path) {
    if (node.kind === 'any') return true;
    if (node.kind === 'scalar') {
      if (matchesScalar(node.type, value)) return true;
      push('error', 'type', path, `${path} : ${typeLabel(node)} attendu, ${describeValue(value)} reçu.`);
      return false;
    }
    if (node.kind === 'union') {
      for (const choice of node.of) {
        if (choice.kind === 'scalar' && matchesScalar(choice.type, value)) return true;
        if (choice.kind === 'object' && isObject(value)) return walk(choice, value, path);
      }
      push('error', 'type', path, `${path} : ${typeLabel(node)} attendu, ${describeValue(value)} reçu.`);
      return false;
    }
    if (node.kind === 'list') {
      if (!Array.isArray(value)) {
        push('error', 'type', path, `${path} : liste attendue, ${describeValue(value)} reçu.`);
        return false;
      }
      value.forEach((item, index) => walk(node.items, item, `${path}[${index}]`));
      return true;
    }
    if (!isObject(value)) {
      push('error', 'type', path || 'fiche', `${path || 'La fiche'} : objet attendu, ${describeValue(value)} reçu.`);
      return false;
    }
    for (const [key, field] of Object.entries(node.fields)) {
      const childPath = path ? `${path}.${key}` : key;
      if (key in value) walk(field.type, value[key], childPath);
      else if (field.required) push('error', 'missing', childPath, `${childPath} : champ obligatoire absent.`);
    }
    for (const key of Object.keys(value)) {
      if (!(key in node.fields)) {
        const childPath = path ? `${path}.${key}` : key;
        push('warning', 'unknown', childPath,
          `${childPath} : champ inconnu du format rpsheet. Il est conservé, mais cardenveil-core refusera la fiche tant qu'il est présent.`);
      }
    }
    return true;
  })(schema, sheet, '');

  return issues;
}

/**
 * Valeur saisie pour un champ `int | str` du contrat (ex. identity.niveau) :
 * un entier écrit seul devient un nombre, tout le reste reste du texte, vide compris.
 */
export function intOrText(input) {
  const text = String(input ?? '').trim();
  return /^-?\d+$/.test(text) ? Number.parseInt(text, 10) : text;
}

/** Nœud de type du contrat pour un chemin « capacities.0.cost.base » (null si inconnu). */
export function typeAt(path, schema = SHEET_SCHEMA) {
  let node = schema;
  for (const key of String(path).split('.')) {
    if (node?.kind === 'union') node = node.of.find(choice => choice.kind === 'object') ?? null;
    if (node?.kind === 'list' && /^\d+$/.test(key)) { node = node.items; continue; }
    if (node?.kind !== 'object' || !(key in node.fields)) return null;
    node = node.fields[key].type;
  }
  return node;
}

const scalarTypes = node => (node?.kind === 'scalar' ? [node.type] : node?.kind === 'union' ? node.of.filter(choice => choice.kind === 'scalar').map(choice => choice.type) : []);

/**
 * Valeur saisie convertie au type exigé par le core pour ce chemin.
 * Retourne undefined quand la saisie ne peut pas être enregistrée (ex. texte dans un champ entier).
 */
export function coerce(path, raw, schema = SHEET_SCHEMA) {
  const types = scalarTypes(typeAt(path, schema));
  if (types.includes('bool')) return Boolean(raw);
  if (types.includes('int') && types.includes('str')) return intOrText(raw);
  const text = String(raw ?? '').trim();
  if (types.includes('float') || types.includes('int')) {
    if (text === '' && types.includes('null')) return null;
    if (types.includes('float') && /^-?\d+([.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
    if (/^-?\d+$/.test(text)) return Number.parseInt(text, 10);
    return types.includes('str') ? text : undefined;
  }
  if (text === '' && types.includes('null') && !types.includes('str')) return null;
  return String(raw ?? '');
}

export const hasErrors = issues => issues.some(issue => issue.severity === 'error');
