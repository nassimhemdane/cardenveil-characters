// Équipement — même fonctionnement que l'Atelier (catalogue, sac, emplacements, mains), mais
// enregistré uniquement dans les champs du format rpsheet :
// - un objet du sac = une entrée de `inventoryItems` ; `slot` dit où il est équipé
//   ('main' / 'off' pour une arme, nom de pièce pour l'équipement, '' dans le sac) ;
// - une arme possède aussi sa ligne d'attaque dans `weapons` (même nom) ;
// - une pièce équipée est recopiée dans `equipment.<slot>`, ce que le site et le core lisent.
// Fonctions pures : elles retournent une nouvelle fiche.
import { EQUIPMENT_CATALOG, FAMILY_SUMMARIES, PROPERTY_TAGS, SLOT_FIELDS } from '../../vendor/sheetEngine.js';
import { BLANK_SHEET, blankItem } from '../model/sheet.js';
import { integer, modifier, plain } from './numbers.js';

export { EQUIPMENT_CATALOG, FAMILY_SUMMARIES, PROPERTY_TAGS, SLOT_FIELDS };

export const HANDS = [['main', 'Main principale'], ['off', 'Main secondaire']];
export const GEAR_SLOTS = [
  ['casque', 'Casque'], ['plastron', 'Plastron'], ['gantelets', 'Gantelets'], ['bottes', 'Bottes'],
  ['cape', 'Cape'], ['anneau', 'Anneau'], ['amulette', 'Amulette'],
];
export const ITEM_TYPES = ['Arme', 'Équipement', 'Consommable', 'Divers'];
/** Champs chiffrés d'une pièce, par emplacement (contrat rpsheet `equipment`). */
export const SLOT_STAT_FIELDS = {
  casque: [['deflexion', 'Déflexion'], ['volonte', 'Volonté']],
  plastron: [['deflexion', 'Déflexion'], ['armure', 'Armure']],
  gantelets: [['deflexion', 'Déflexion'], ['initiative', 'Initiative']],
  bottes: [['deflexion', 'Déflexion'], ['vitesse', 'Vitesse']],
  cape: [['deflexion', 'Déflexion']],
  anneau: [],
  amulette: [],
};

const clone = value => JSON.parse(JSON.stringify(value));
export const isWeapon = item => item?.type === 'Arme';
export const isGear = item => item?.type === 'Équipement' || item?.type === 'Armure';
export const itemText = item => plain([item?.name, item?.family, item?.attributs, item?.degats].join(' '));
export const isTwoHanded = (item, race) => !/goliath/i.test(String(race ?? '')) && /deux\s*mains|2\s*mains/.test(itemText(item));
export const isRanged = item => /\b(distance|tir|lancer|arc\b|arbalete|catalyseur)/.test(itemText(item));
export const isShield = item => /bouclier|rempart/.test(itemText(item));
export const isStraightSword = item => /epees? droites?|\bgarde\b/.test(itemText(item));

/** Catalogue : groupes d'armes, pièces d'équipement, consommables. */
export function catalogGroups() {
  return EQUIPMENT_CATALOG.map(group => ({ ...group, items: group.items.map(entry => ({ ...entry, family: group.family, kind: group.kind })) }));
}

export function findTemplate(name) {
  for (const group of catalogGroups()) {
    const hit = group.items.find(entry => entry.nom === name);
    if (hit) return hit;
  }
  return null;
}

/** Dé d'une arme : moitié de son maximum (« 1d8 » → 4), 0 sinon. */
export function weaponParade(de) {
  const match = /(\d*)\s*d\s*(\d+)/i.exec(String(de ?? ''));
  if (!match) return 0;
  const count = match[1] === '' ? 1 : Number.parseInt(match[1], 10);
  return Math.floor((count * Number.parseInt(match[2], 10)) / 2);
}

/** Objet d'inventaire (contrat rpsheet) depuis une entrée du catalogue, ou vierge. */
export function itemFromTemplate(template, kind = 'arme') {
  const item = blankItem('inventoryItems');
  const type = template ? (template.kind === 'consommable' ? 'Consommable' : template.kind === 'armure' ? 'Équipement' : 'Arme') : (kind === 'arme' ? 'Arme' : kind === 'armure' ? 'Équipement' : kind === 'consommable' ? 'Consommable' : 'Divers');
  item.type = type;
  item.name = template?.nom ?? '';
  if (type === 'Arme') {
    item.weaponName = item.name;
    item.family = template?.family ?? '';
    item.familySummary = FAMILY_SUMMARIES[item.family] ?? '';
    item.degats = template ? `${template.de}${template.degats ? ` ${template.degats}` : ''}` : '';
    item.attributs = template?.proprietes ?? '';
    item.parade = template && !isRanged({ attributs: item.attributs, family: item.family }) ? weaponParade(template.de) : '';
  } else if (type === 'Équipement') {
    item.family = 'Équipement';
    item.attributs = template?.proprietes ?? '';
    item.equipmentData = { ...item.equipmentData, nom: item.name, ...Object.fromEntries((SLOT_STAT_FIELDS[template?.slot] ?? []).map(([key]) => [key, ''])) };
    if (template?.slot) item.slotHint = template.slot; // emplacement visé, retiré avant enregistrement
  } else {
    item.attributs = template?.effet ?? '';
  }
  return item;
}

/** Ligne d'attaque `weapons[]` correspondant à un objet Arme. */
export function weaponLine(item, stats = {}) {
  const line = blankItem('weapons');
  const text = itemText(item);
  const agile = integer(stats.agilite) !== null && integer(stats.force) !== null && integer(stats.agilite) >= integer(stats.force);
  line.nom = item.weaponName || item.name;
  line.de = /\d*d\d+/i.exec(String(item.degats ?? ''))?.[0] ?? '';
  line.forceAgi = /distance|tir\b|arc\b|arbalete/.test(text) ? 'Agilité' : /finesse/.test(text) && agile ? 'Agilité' : /catalyseur/.test(text) ? 'Esprit' : 'Force';
  line.notes = item.attributs ?? '';
  return line;
}

const weaponIndex = (sheet, item) => (sheet.weapons ?? []).findIndex(line => line?.nom && line.nom === (item.weaponName || item.name));

/** Ajoute un objet au sac (en tête), avec sa ligne d'arme si nécessaire. */
export function addItem(sheet, item) {
  const next = clone(sheet);
  const { slotHint, ...stored } = item;
  next.inventoryItems = [stored, ...(next.inventoryItems ?? [])];
  if (isWeapon(stored) && weaponIndex(next, stored) === -1) next.weapons = [weaponLine(stored, next.stats), ...(next.weapons ?? [])];
  return { sheet: next, index: 0, slotHint };
}

export function removeItem(sheet, index) {
  const next = clone(sheet);
  const [item] = next.inventoryItems.splice(index, 1);
  if (!item) return next;
  if (isWeapon(item)) {
    const position = weaponIndex(next, item);
    if (position !== -1 && !next.inventoryItems.some(other => isWeapon(other) && (other.weaponName || other.name) === (item.weaponName || item.name))) next.weapons.splice(position, 1);
  }
  if (isGear(item) && SLOT_FIELDS[item.slot] && next.equipment?.[item.slot]?.nom === item.name) next.equipment[item.slot] = clone(BLANK_SHEET.equipment[item.slot]);
  return next;
}

/** Données de l'emplacement `equipment.<slot>` à partir d'un objet, dans le format du contrat. */
export function slotData(item, slot) {
  const base = clone(BLANK_SHEET.equipment[slot]);
  const data = item.equipmentData ?? {};
  base.nom = item.name ?? '';
  base.raretePrix = item.raretePrix ?? data.raretePrix ?? '';
  base.enchantement = data.enchantement ?? '';
  base.description = item.description ?? data.description ?? '';
  for (const [key] of SLOT_STAT_FIELDS[slot] ?? []) base[key] = data[key] ?? '';
  return base;
}

/** Mains : { main, off, twoHanded } avec l'index de l'objet occupant, ou null. */
export function handSlots(sheet) {
  const items = sheet.inventoryItems ?? [];
  const main = items.findIndex(item => isWeapon(item) && item.slot === 'main');
  const off = items.findIndex(item => isWeapon(item) && item.slot === 'off');
  const twoHanded = main !== -1 && isTwoHanded(items[main], sheet.identity?.race);
  return { main: main === -1 ? null : main, off: off === -1 || twoHanded ? null : off, twoHanded };
}

/** Équipe un objet : une arme dans une main, une pièce dans son emplacement. */
export function equipItem(sheet, index, where) {
  const next = clone(sheet);
  const item = next.inventoryItems[index];
  if (!item) return next;
  if (isWeapon(item)) {
    const hand = where === 'off' ? 'off' : 'main';
    const two = isTwoHanded(item, next.identity?.race);
    next.inventoryItems.forEach((other, position) => {
      if (position === index) return;
      if (!isWeapon(other) || !['main', 'off'].includes(other.slot)) return;
      if (two || other.slot === hand || isTwoHanded(other, next.identity?.race)) other.slot = '';
    });
    item.slot = two ? 'main' : hand;
    if (weaponIndex(next, item) === -1) next.weapons = [weaponLine(item, next.stats), ...(next.weapons ?? [])];
    return next;
  }
  const slot = SLOT_FIELDS[where] ? where : item.slot;
  if (!SLOT_FIELDS[slot]) return next;
  next.inventoryItems.forEach((other, position) => { if (position !== index && isGear(other) && other.slot === slot) other.slot = ''; });
  item.slot = slot;
  next.equipment[slot] = slotData(item, slot);
  return next;
}

export function unequipItem(sheet, index) {
  const next = clone(sheet);
  const item = next.inventoryItems[index];
  if (!item) return next;
  if (isGear(item) && SLOT_FIELDS[item.slot]) next.equipment[item.slot] = clone(BLANK_SHEET.equipment[item.slot]);
  item.slot = '';
  return next;
}

/** Garde l'emplacement et la ligne d'arme en accord avec l'objet (appliqué à chaque modification). */
export function syncItems(sheet) {
  for (const item of sheet.inventoryItems ?? []) {
    if (isGear(item) && SLOT_FIELDS[item.slot]) sheet.equipment[item.slot] = slotData(item, item.slot);
    if (isWeapon(item)) {
      const line = (sheet.weapons ?? []).find(entry => entry?.nom === (item.weaponName || item.name));
      if (line) {
        const fresh = weaponLine(item, sheet.stats);
        line.de = fresh.de;
        line.notes = fresh.notes;
        if (!line.forceAgi) line.forceAgi = fresh.forceAgi;
      }
    }
  }
  return sheet;
}

/** Garde : somme des dés/2 des armes de mêlée équipées. */
export function garde(sheet) {
  return (sheet.inventoryItems ?? [])
    .filter(item => isWeapon(item) && ['main', 'off'].includes(item.slot) && !isRanged(item))
    .reduce((total, item) => total + weaponParade(item.degats), 0);
}

/** Modificateur de parade : Agilité ; Force avec un bouclier ; Force + Agilité avec une épée droite. */
export function paradeModifier(sheet) {
  const equipped = (sheet.inventoryItems ?? []).filter(item => isWeapon(item) && ['main', 'off'].includes(item.slot));
  const score = id => integer(sheet.stats?.[id]);
  if ([score('force'), score('agilite')].some(value => value === null)) return null;
  if (equipped.some(isShield)) return modifier(score('force'));
  if (equipped.some(isStraightSword)) return modifier(score('force')) + modifier(score('agilite'));
  return modifier(score('agilite'));
}

/** Ancienne ligne d'arme sans objet associé (fiches importées) → objet du sac correspondant. */
export function itemFromWeaponLine(line) {
  const item = itemFromTemplate(findTemplate(line.nom), 'arme');
  item.name = line.nom ?? '';
  item.weaponName = item.name;
  if (!item.degats) item.degats = line.de ?? '';
  if (!item.attributs) item.attributs = line.notes ?? '';
  return item;
}

export const propertyTags = text => String(text ?? '').split(',').map(part => part.trim()).filter(Boolean)
  .map(label => PROPERTY_TAGS.find(tag => plain(tag.label) === plain(label.replace(/\s*\(.*\)$/, ''))) ?? { id: plain(label), label, desc: '' });
