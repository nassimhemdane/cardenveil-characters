// Équilibrage des créatures d'après « Règles de conversion des PNJ » (profil abstrait).
//
// - Budget de caractéristiques : 45 + niveau, chaque caractéristique entre 6 et 24.
// - Budget offensif : B_off = A·bA + BA·bBA + 0,5·R·bR, avec des budgets unitaires en d6 par ressource
//   (abstract.budgetOffensif.action / bonusAction / reaction).
// - Budget d'une capacité : b_ressource × multiplicateur du code (AT 0,75 ; 1 ; 1,3 ; 1,6) × part offensive
//   selon sa nature (dégâts purs 100 %, contrôle léger 50 %, contrôle lourd 0 %) ; un soin actif coûte 2×.
// - DB : K = D_théorique ÷ équivalent d6 d'un DB, où E[DB] tient compte du dé, du modificateur, du Miss,
//   des explosions et de Finesse ; multiples de 0,5 DB. VB : nombre entier de d6.
// - DC d'une sauvegarde = valeur de la caractéristique associée (pas son modificateur).
// - PV : budget de vitalité − ½ × (3 rounds × régénération) − ½ × PV économisés par les protections.
// Fonctions pures. Tout arrondi d'une règle se fait à l'inférieur ; les suggestions DB/VB sont des arrondis
// au plus proche (légère surestimation privilégiée par le guide).
import { CAPACITY_CODES } from '../model/npc.js';
import { integer, modifier, plain } from './numbers.js';

export const ROUNDS = 3;
export const PJ_DAMAGE_PER_ROUND = 50;
export const D6 = 3.5;

/** Nature d'une capacité → part du budget consacrée aux dégâts (§7.1) et catégorie attendue (§6.3). */
export const NATURES = [
  { id: 'degats', label: 'Dégâts purs', share: 1, category: 'R' },
  { id: 'soft-cc', label: 'Dégâts et contrôle léger', share: 0.5, category: usage => (/bonus/i.test(usage) ? 'N' : 'R') },
  { id: 'hard-cc', label: 'Contrôle lourd', share: 0, category: 'N' },
  { id: 'protection', label: 'Protection', share: 0, category: 'N' },
  { id: 'soin', label: 'Soin', share: 0.5, category: 'N', heal: true },
  { id: 'utilitaire', label: 'Utilitaire', share: 0, category: 'N' },
];
export const natureOf = id => NATURES.find(nature => nature.id === id) ?? null;

// Mots qui trahissent la nature d'une capacité, quand le concepteur ne l'a pas fixée (catégorisation cachée).
const HARD_CC = /(etourdi|paralys|petrifi|immobilis|entrave|endormi|sommeil|charme|domine|controle mental|incapacit|neutralis|banni|empris|saisi|agripp|etreint|ligot|figé|fige|gel(e|é) sur place|ne peut (plus )?(agir|bouger)|perd (son|ses) action)/;
const SOFT_CC = /(ralenti|a terre|renvers|repouss|projet|desavantage|aveugl|assourdi|effray|peur|panique|terreur|affaibli|empoisonn|recul|deplace la cible|attire|vulnerab|reduit (le|la|les) (mouvement|vitesse|armure|parade))/;
const HEAL = /(soigne|soin|regagne|recupere .*pv|rend .*pv|restaure)/;
const PROTECTION = /(bouclier|protege|protection|reduit (les|des) degats|resistance|parade|absorbe|intercept|bloque (une|l')attaque|annule (une|l')attaque)/;

/**
 * Nature déduite d'une capacité (dégâts, contrôle léger, contrôle lourd, protection, soin, utilitaire) :
 * texte (nom, description, effets de sauvegarde, déclencheur) et présence de dégâts.
 */
export function inferNature(capacity) {
  const text = plain([capacity?.name, capacity?.description, capacity?.save?.effectOnSuccess, capacity?.save?.effectOnFailure, capacity?.trigger].filter(Boolean).join(' '));
  const damaging = (capacity?.damage ?? []).some(component => Number(component?.value) > 0) || /(degats|dégâts|\bdb\b|\bvb\b|\d+d\d+)/.test(text);
  if (HEAL.test(text) && !damaging) return 'soin';
  if (HARD_CC.test(text)) return 'hard-cc';
  if (SOFT_CC.test(text)) return damaging ? 'soft-cc' : 'hard-cc';
  if (PROTECTION.test(text) && !damaging) return 'protection';
  if (damaging || capacity?.code === 'AT' || /^R/.test(capacity?.code ?? '')) return 'degats';
  return 'utilitaire';
}

/** Nature retenue : celle fixée dans la fiche, sinon la nature déduite. { nature, inferred } */
export function effectiveNature(capacity) {
  const explicit = natureOf(capacity?.nature);
  return explicit ? { nature: explicit, inferred: false } : { nature: natureOf(inferNature(capacity)), inferred: true };
}

export const expectedCategory = (nature, usage) => {
  const entry = natureOf(nature);
  if (!entry) return null;
  return typeof entry.category === 'function' ? entry.category(usage ?? '') : entry.category;
};

/** Budget de caractéristiques d'un niveau (§3.1). */
export const statBudget = niveau => (integer(niveau) === null ? null : 45 + integer(niveau));
export const STAT_MIN = 6;
export const STAT_MAX = 24;

/** Ressource consommée par un usage. */
export function resourceOf(usage) {
  const text = plain(usage);
  if (text.includes('reaction')) return 'reaction';
  if (text.includes('bonus')) return 'bonusAction';
  return 'action';
}

const number = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Budgets unitaires (d6) et budget global (§5.1). */
export function offensiveBudget(npc) {
  const budget = npc?.abstract?.budgetOffensif ?? {};
  const units = { action: number(budget.action), bonusAction: number(budget.bonusAction), reaction: number(budget.reaction) };
  const counts = { action: integer(npc?.resources?.actions), bonusAction: integer(npc?.resources?.bonusActions), reaction: integer(npc?.resources?.reactions) };
  const terms = [counts.action, units.action, counts.bonusAction, units.bonusAction, counts.reaction, units.reaction];
  const global = terms.every(term => term !== null) ? counts.action * units.action + counts.bonusAction * units.bonusAction + 0.5 * counts.reaction * units.reaction : null;
  return { units, counts, global, defined: Object.values(units).some(value => value !== null) };
}

/** Seuil de Miss d'un PNJ (§4.6) : 10+ → 1, 8–9 → 2, 6–7 → 3 (table du guide, écrite sans arrondi supérieur). */
export const missThreshold = agilite => { const agi = integer(agilite); return agi === null || agi >= 10 ? 1 : 1 + Math.floor((11 - agi) / 2); };

/** Nombre de faces d'une arme (`de` : 8 ou « d8 »). */
export const weaponSides = de => { const match = /(\d+)/.exec(String(de ?? '')); return match ? Number(match[1]) : null; };

/**
 * Espérance d'un jet DB (§7.5) : résultats initiaux au-dessus du Miss, modificateur ajouté une fois,
 * explosion au maximum (répétée), Finesse ajoute le mod. d'Agilité à chaque explosion.
 * Retourne { expected, perDb (équivalent d6), sides, bonus, miss } ou null.
 */
export function expectedDb(weapon, npc) {
  const sides = weaponSides(weapon?.de);
  if (!sides || sides < 2) return null;
  const stat = integer(npc?.stats?.[weapon?.caracteristique ?? 'force']);
  const bonus = (stat === null ? 0 : modifier(stat)) + (number(weapon?.bonusDegats) ?? 0);
  const miss = missThreshold(npc?.stats?.agilite);
  const finesse = (weapon?.proprietes ?? []).some(property => plain(property) === 'finesse');
  const agiBonus = finesse && integer(npc?.stats?.agilite) !== null ? modifier(integer(npc.stats.agilite)) : 0;
  let hits = 0;
  for (let face = miss + 1; face <= sides; face++) hits += face + bonus;
  const explosion = ((sides + 1) / 2 + agiBonus) * (sides / (sides - 1));
  const expected = (hits + explosion) / sides;
  return { expected, perDb: expected / D6, sides, bonus, miss, finesse };
}

// Multiple de 0,5 DB le plus proche par excès (légère surestimation privilégiée par le guide), tolérance 0,05.
const roundHalf = value => Math.ceil(value * 2 - 0.1) / 2;

/**
 * Budget et suggestion d'une capacité (§7). Retourne null si le profil abstrait ne donne pas le budget
 * unitaire de la ressource. Sinon : { unit, multiplier, share, budget, theoretical, nature, mode,
 * weapon, perDb, value, approx, heal }.
 */
export function capacityBalance(npc, capacity) {
  const code = CAPACITY_CODES[capacity?.code];
  const { units } = offensiveBudget(npc);
  const resource = resourceOf(capacity?.usage);
  const unit = units[resource];
  if (!code || unit === null) return null;
  const { nature, inferred } = effectiveNature(capacity);
  const budget = unit * code.multiplier;
  const theoretical = budget * nature.share;
  const first = (capacity?.damage ?? [])[0];
  const mode = first?.mode === 'DB' || first?.mode === 'VB' ? first.mode : nature.share > 0 ? 'VB' : null;
  const result = { unit, multiplier: code.multiplier, share: nature.share, budget, theoretical, nature, inferred, mode, resource, heal: Boolean(nature.heal) };
  if (nature.heal) { result.value = Math.round(theoretical); result.approx = result.value; return result; }   // soin : coût 2× → moitié du budget
  if (!mode || theoretical <= 0) { result.value = 0; result.approx = 0; return result; }
  if (mode === 'DB') {
    const weapon = (npc?.weapons ?? []).find(item => item.id === first?.weaponId) ?? (npc?.weapons ?? [])[0];
    const estimate = weapon ? expectedDb(weapon, npc) : null;
    if (!estimate) return { ...result, value: null, approx: null, weapon: null };
    result.weapon = weapon;
    result.perDb = estimate.perDb;
    result.value = Math.max(0.5, roundHalf(theoretical / estimate.perDb));
    result.approx = result.value * estimate.perDb;
    return result;
  }
  result.value = Math.max(1, Math.round(theoretical));
  result.approx = result.value;
  return result;
}

/** DC attendu d'une sauvegarde : valeur de la caractéristique associée à la capacité (§8.5). */
export function expectedDc(npc, capacity) {
  const key = plain(capacity?.incantation ?? '');
  const stat = ['force', 'agilite', 'esprit', 'social'].find(id => plain(id) === key || plain({ force: 'force', agilite: 'agilite', esprit: 'esprit', social: 'social' }[id]) === key);
  return stat ? integer(npc?.stats?.[stat]) : null;
}

/**
 * Changements à écrire pour équilibrer toutes les capacités : première composante de dégâts et DC.
 * [{ path, value, from, label }]
 */
export function balanceChanges(npc) {
  const changes = [];
  (npc?.capacities ?? []).forEach((capacity, index) => {
    const name = capacity.name?.trim() || `capacité ${index + 1}`;
    const balance = capacityBalance(npc, capacity);
    if (balance && balance.value !== null && balance.value !== undefined && !balance.heal && balance.mode && balance.share > 0 && capacity.damage?.[0]) {
      const current = capacity.damage[0].value;
      if (current !== balance.value) changes.push({ path: `capacities.${index}.damage.0.value`, value: balance.value, from: current, label: `${name} : ${balance.value} ${balance.mode}` });
    }
    const dc = expectedDc(npc, capacity);
    if (capacity.save && dc !== null && capacity.save.dc !== dc) changes.push({ path: `capacities.${index}.save.dc`, value: dc, from: capacity.save.dc, label: `${name} : DC ${dc}` });
  });
  return changes;
}

/** PV max calculé sur le profil abstrait, s'il diffère de la fiche : [{ path, value, from, label }]. */
export function vitalityChanges(npc) {
  const life = vitality(npc);
  if (!life || integer(npc?.derived?.pvMax) === life.final) return [];
  if (npc.abstract.repartition?.manuel?.includes?.('derived.pvMax')) return []; // PV fixés à la main
  return [{ path: 'derived.pvMax', value: life.final, from: npc?.derived?.pvMax ?? null, label: `PV max ${life.final}` }];
}

/** Tout ce que la synchronisation sur le profil abstrait écrit : PV, dégâts (valeur) et DC. */
export function abstractChanges(npc) {
  return [...vitalityChanges(npc), ...balanceChanges(npc)];
}

/**
 * Applique en place la synchronisation sur le profil abstrait. Avec `createDamage`, une capacité
 * offensive sans composante de dégâts en reçoit une (DB avec l'arme pour une attaque d'arme, VB sinon),
 * pour que la valeur calculée soit écrite. Retourne les changements appliqués.
 */
export function applyAbstract(npc, { createDamage = false } = {}) {
  if (createDamage) {
    (npc?.capacities ?? []).forEach(capacity => {
      if ((capacity.damage ?? []).length) return;
      const { nature } = effectiveNature(capacity);
      if (!(nature.share > 0) || nature.heal || !CAPACITY_CODES[capacity.code] || !capacityBalance(npc, capacity)) return;
      const weapon = (npc.weapons ?? [])[0];
      const weaponAttack = weapon && (capacity.code === 'AT' || /(arme|griffe|morsure|frappe|coup|lame|epee|hache|queue|corne|poing)/.test(plain(`${capacity.name} ${capacity.description}`)));
      capacity.damage = [weaponAttack
        ? { mode: 'DB', value: 1, weaponId: weapon.id, damageType: weapon.typeDegats?.[0] ?? '' }
        : { mode: 'VB', value: 1, weaponId: null, damageType: '' }];
    });
  }
  const changes = abstractChanges(npc);
  for (const { path, value } of changes) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((node, key) => node[key], npc)[last] = value;
  }
  return changes;
}

/** Vitalité (§9) : budget − ½ régénération sur 3 rounds − ½ PV économisés par une réduction générale. */
export function vitality(npc) {
  const abstract = npc?.abstract ?? {};
  const budget = number(abstract.budgetVitalite);
  if (budget === null) return null;
  const pj = number(abstract.equivalentPj) ?? 1;
  const regen = number(abstract.regenerationParRound) ?? 0;
  const fraction = number(abstract.reductionDegats) ?? 0;
  const rounds = number(abstract.reductionRounds) ?? 0;
  const healing = ROUNDS * regen;
  const saved = PJ_DAMAGE_PER_ROUND * pj * fraction * rounds;
  const correction = 0.5 * healing + 0.5 * saved;
  return { budget, regen, healing, fraction, rounds, saved, correction, final: Math.max(1, Math.floor(budget - correction)) };
}

/** Diagnostics d'équilibrage (informatifs). */
export function balanceDiagnostics(npc) {
  const issues = [];
  const push = (severity, code, path, message, section) => issues.push({ severity, code, path, message, section });
  const target = statBudget(npc?.identity?.niveau);
  const stats = ['force', 'agilite', 'esprit', 'social'].map(key => integer(npc?.stats?.[key]));
  if (stats.every(value => value !== null)) {
    const total = stats.reduce((a, b) => a + b, 0);
    if (target !== null && total !== target) push('info', 'stat-budget', 'stats', `Caractéristiques : ${total} points pour un budget de ${target} (45 + niveau ${npc.identity.niveau}).`, 'caracteristiques');
    stats.forEach((value, index) => { if (value < STAT_MIN || value > STAT_MAX) push('warning', 'stat-range', `stats.${['force', 'agilite', 'esprit', 'social'][index]}`, `${['Force', 'Agilité', 'Esprit', 'Social'][index]} ${value} : un PNJ converti reste entre ${STAT_MIN} et ${STAT_MAX}.`, 'caracteristiques'); });
  }
  const life = vitality(npc);
  if (life && integer(npc.derived?.pvMax) !== null && integer(npc.derived.pvMax) !== life.final) push('info', 'vitality', 'derived.pvMax', `PV ${npc.derived.pvMax} ; le budget de vitalité corrigé donne ${life.final}.`, 'profil');
  (npc?.capacities ?? []).forEach((capacity, index) => {
    const name = capacity.name?.trim() || `capacité ${index + 1}`;
    const { nature: retained } = effectiveNature(capacity);
    const category = expectedCategory(retained.id, capacity.usage);
    if (category && capacity.code && capacity.code !== 'AT' && !capacity.code.startsWith(category)) push('info', 'category', `capacities.${index}.code`, `${name} : une capacité « ${retained.label} » relève normalement de ${category === 'R' ? 'R (Assaut, rouge)' : 'N (Manœuvre, noir)'}.`, 'capacites');
    const dc = expectedDc(npc, capacity);
    if (capacity.save && dc !== null && capacity.save.dc !== dc) push('info', 'dc', `capacities.${index}.save.dc`, `${name} : DC ${capacity.save.dc} ; le guide fixe le DC à la caractéristique associée (${dc}).`, 'capacites');
    const balance = capacityBalance(npc, capacity);
    if (balance && balance.value !== null && !balance.heal && balance.share > 0 && capacity.damage?.[0] && capacity.damage[0].value !== balance.value) push('info', 'budget', `capacities.${index}.damage.0.value`, `${name} : ${capacity.damage[0].value} ${capacity.damage[0].mode} pour un budget de ${balance.theoretical.toFixed(1)} d6 (suggestion ${balance.value} ${balance.mode}).`, 'capacites');
  });
  return issues;
}
