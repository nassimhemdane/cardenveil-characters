// Règles des créatures : suggestions par tier (banque du bestiaire + règles du tracker),
// cohérence des capacités, diagnostics identiques aux avertissements du tracker Initiative.
// Tout arrondi se fait à l'inférieur.
import bank from '../reference/creature-bank.generated.json' with { type: 'json' };
import { CAPACITY_CODES, TIER_RULES } from '../model/npc.js';
import { integer, modifier } from './numbers.js';
import { actionEconomy, applyDistribution, distributionOf, resourcesFor, totalsFor } from './distribution.js';
import { applyAbstract, balanceDiagnostics, missThreshold, offensiveBudget, vitality } from './balance.js';

export const CREATURE_BANK = bank;
const SKILLS_16 = ['athletisme', 'resilience', 'acrobaties', 'discretion', 'escamotage', 'arcanes', 'investigation', 'perception', 'culture', 'survie', 'persuasion', 'tromperie', 'intimidation', 'representation', 'perspicacite', 'dressage'];
export const NPC_SKILLS = SKILLS_16;

export const tierOf = npc => TIER_RULES[npc?.identity?.tier] ?? null;
export const tierBank = npc => bank.tiers[String(npc?.identity?.tier ?? '')] ?? null;
const SOURCE_RULES = 'Guidelines — Création de créature';
const SOURCE_TRACKER = 'Règles du tracker Initiative (CardenveilNpc.ts)';
const SOURCE_BANK = 'Médiane des créatures publiées de ce tier';

/**
 * Valeurs calculées ou suggérées : [{ path, label, value, formula, source, kind: 'rule'|'bank' }].
 * `rule` : formule des règles ; `bank` : médiane du bestiaire pour ce tier (suggestion).
 */
export function npcSuggestions(npc) {
  const agi = integer(npc?.stats?.agilite);
  const esp = integer(npc?.stats?.esprit);
  const tier = tierOf(npc);
  const medians = tierBank(npc);
  const distribution = distributionOf(npc);
  // Une valeur fixée à la main reste une simple suggestion : « Synchroniser » ne l'écrase pas.
  const kindOf = path => (distribution?.manuel.includes(path) ? 'bank' : 'rule');
  const out = [];
  const push = (path, label, value, formula, source, kind) => { if (value !== null && value !== undefined) out.push({ path, label, value, formula, source, kind }); };
  if (agi !== null) {
    push('derived.initiative', 'Initiative', 2 * modifier(agi), "2 × mod. d'Agilité", SOURCE_RULES, 'rule');
    push('derived.mouvement', 'Mouvement', 10, 'mouvement de référence d\'un PNJ converti : 10 m, à adapter si la source est lente ou rapide', 'Règles de conversion des PNJ', 'rule');
    push('derived.seuilMiss', 'Seuil de miss', missThreshold(agi), 'Agilité 10+ → 1 ; 8–9 → 2 ; 6–7 → 3', 'Règles de conversion des PNJ', 'rule');
  }
  if (esp !== null) push('derived.seuilPerception', 'Perception', 10 + modifier(esp), "10 + mod. d'Esprit", SOURCE_TRACKER, 'rule');
  if (distribution) {
    const { economy } = totalsFor(npc.abstract.equivalentPj);
    const resources = resourcesFor(economy);
    const formula = `économie d'action ${String(actionEconomy(resources)).replace('.', ',')} pour ${String(npc.abstract.equivalentPj).replace('.', ',')} joueur(s)`;
    for (const [key, label] of [['actions', 'Actions'], ['bonusActions', 'Bonus actions'], ['reactions', 'Réactions']]) push(`resources.${key}`, label, resources[key], formula, 'Profil abstrait', kindOf(`resources.${key}`));
  } else if (tier) {
    push('resources.actions', 'Actions', tier.actions ?? medians?.actions, `tier ${tier.name}`, tier.actions === null ? SOURCE_BANK : SOURCE_TRACKER, tier.actions === null ? 'bank' : 'rule');
    push('resources.bonusActions', 'Bonus actions', tier.bonusActions ?? medians?.bonusActions, `tier ${tier.name}`, tier.bonusActions === null ? SOURCE_BANK : SOURCE_TRACKER, tier.bonusActions === null ? 'bank' : 'rule');
    push('resources.reactions', 'Réactions', tier.reactions ?? medians?.reactions, `tier ${tier.name}`, tier.reactions === null ? SOURCE_BANK : SOURCE_TRACKER, tier.reactions === null ? 'bank' : 'rule');
  }
  if (tier) {
    push('legendaryBreaks.nombre', 'Ruptures légendaires', tier.breaks ?? medians?.ruptures, `tier ${tier.name}`, tier.breaks === null ? SOURCE_BANK : SOURCE_TRACKER, tier.breaks === null ? 'bank' : 'rule');
    push('passives.pioche', 'Pioche', tier.draw ? tier.draw[0] : medians?.pioche, tier.draw ? `tier ${tier.name} : ${tier.draw[0]}–${tier.draw[1]}` : `tier ${tier.name}`, tier.draw ? SOURCE_TRACKER : SOURCE_BANK, tier.draw ? 'rule' : 'bank');
  }
  const life = vitality(npc);
  if (life) push('derived.pvMax', 'PV max', life.final, `budget de vitalité ${life.budget}${life.correction ? ` − corrections ${life.correction}` : ''}`, 'Règles de conversion des PNJ', kindOf('derived.pvMax'));
  const offensive = offensiveBudget(npc);
  if (offensive.global !== null) push('abstract.budgetOffensif.global', 'Budget offensif global', offensive.global, 'A × bA + BA × bBA + 0,5 × R × bR', 'Règles de conversion des PNJ', 'rule');
  if (medians) {
    if (!life) push('derived.pvMax', 'PV max', medians.pvMax, 'valeur fixe selon le niveau de puissance', SOURCE_BANK, 'bank');
    push('defense.armure', 'Armure', medians.armure, 'réduction passive, 0 à 5', SOURCE_BANK, 'bank');
    push('derived.seuilCritique', 'Seuil de critique', medians.seuilCritique, 'indiqué dans les traits', SOURCE_BANK, 'bank');
    push('derived.zoneControle', 'Zone de contrôle', medians.zoneControle, '1,5 m par défaut, 3–5 m si étendue', SOURCE_BANK, 'bank');
    push('identity.niveau', 'Niveau', medians.niveau, 'niveau de puissance', SOURCE_BANK, 'bank');
  }
  return out;
}

const readPath = (object, path) => path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), object);
const empty = value => value === null || value === undefined || value === '';

/** Suggestions dont la fiche s'écarte ou qu'elle ne renseigne pas : [{ ...suggestion, from, status }]. */
export function npcPending(npc, { onlyEmpty = false } = {}) {
  return npcSuggestions(npc).map(item => {
    const from = readPath(npc, item.path);
    const status = empty(from) ? 'empty' : Number(from) === Number(item.value) ? 'match' : 'differs';
    return { ...item, from, status };
  }).filter(item => item.status === 'empty' || (!onlyEmpty && item.status === 'differs' && item.kind === 'rule'));
}

/** Coût et couleur d'un code de capacité. */
export const codeInfo = code => CAPACITY_CODES[code] ?? null;
export const usageResources = usage => {
  const text = String(usage ?? '').toLowerCase();
  if (text.includes('réaction') || text.includes('reaction')) return { actions: 0, bonusActions: 0, reactions: 1 };
  if (text.includes('bonus')) return { actions: 0, bonusActions: 1, reactions: 0 };
  if (text.includes('légendaire') || text.includes('mythique')) return { actions: 0, bonusActions: 0, reactions: 0 };
  return { actions: 1, bonusActions: 0, reactions: 0 };
};
export const defaultDamage = (code, mode) => bank.damage[`${code}/${mode}`]?.median ?? (mode === 'DB' ? 2.5 : 7);
export const defaultDc = npc => bank.dcByTier[String(npc?.identity?.tier ?? '')] ?? 15;

/** Met en place les champs dérivés d'une capacité à partir de son code et de son usage (en place). */
export function applyCapacityCode(capacity) {
  const info = codeInfo(capacity.code);
  if (info) {
    capacity.cost = { ...(capacity.cost ?? {}), color: info.color, total: info.cost };
    capacity.categorie = info.family;
  }
  capacity.resourceCost = usageResources(capacity.usage);
  if (capacity.nature === undefined) capacity.nature = null;
  return capacity;
}

/** Cohérence automatique d'une créature (crochet de modification) : identifiants, coûts, miroir des armes. */
export function normalizeNpc(npc) {
  const used = new Set();
  (npc.weapons ?? []).forEach((weapon, index) => {
    const base = String(weapon.nom ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `arme-${index + 1}`;
    if (!weapon.id || used.has(weapon.id)) { let id = base; let n = 2; while (used.has(id)) id = `${base}-${n++}`; weapon.id = id; }
    used.add(weapon.id);
  });
  if (npc.equipment && typeof npc.equipment === 'object') npc.equipment.armes = (npc.weapons ?? []).map(weapon => weapon.nom).filter(Boolean);
  (npc.capacities ?? []).forEach((capacity, index) => {
    if (!capacity.id) capacity.id = `${npc.id ?? 'creature'}-capacities-${index + 1}`;
    applyCapacityCode(capacity);
  });
  if (npc.abstract && typeof npc.abstract === 'object') {
    const stats = ['force', 'agilite', 'esprit', 'social'].map(key => integer(npc.stats?.[key]));
    if (stats.every(value => value !== null)) npc.abstract.budgetCaracteristiques = stats.reduce((a, b) => a + b, 0);
    applyDistribution(npc); // sans effet tant que la répartition automatique n'est pas activée
    // Option « synchroniser sur le profil abstrait » : PV, dégâts (valeur) et DC suivent le profil à chaque modification.
    if (npc.abstract.equilibrageAuto === true) applyAbstract(npc);
  }
  return npc;
}

/** Diagnostics non bloquants, identiques aux avertissements du tracker, plus les règles de création. */
export function npcDiagnostics(npc) {
  const issues = [];
  const push = (severity, code, path, message) => issues.push({ severity, code, path, message, section: sectionOf(path) });
  const tier = tierOf(npc);
  if (!npc?.identity?.tier) push('warning', 'tier', 'identity.tier', 'Aucun tier : les ressources, ruptures et pioche ne peuvent pas être vérifiés.');
  if (tier) {
    for (const key of ['actions', 'bonusActions', 'reactions']) {
      if (tier[key] !== null && !empty(npc.resources?.[key]) && npc.resources[key] !== tier[key]) push('warning', 'resources', `resources.${key}`, `${key} : ${npc.resources[key]} au lieu de ${tier[key]} pour un ${tier.name} (valeur explicite conservée par le tracker).`);
    }
    if (tier.breaks !== null && !empty(npc.legendaryBreaks?.nombre) && npc.legendaryBreaks.nombre !== tier.breaks) push('warning', 'breaks', 'legendaryBreaks.nombre', `Ruptures légendaires : ${npc.legendaryBreaks.nombre} au lieu de ${tier.breaks} pour un ${tier.name}.`);
    const draw = npc.passives?.pioche;
    if (tier.draw && !empty(draw) && (draw < tier.draw[0] || draw > tier.draw[1])) push('warning', 'draw', 'passives.pioche', `Pioche ${draw} hors de la plage ${tier.draw[0]}–${tier.draw[1]} d'un ${tier.name}.`);
    if (npc.identity.tier < 4 && npc.totem) push('warning', 'totem', 'totem', "Un Totem n'est accessible qu'à partir du T4.");
    if (npc.identity.tier === 1) for (const key of ['force', 'agilite', 'esprit', 'social']) if (npc.stats?.[key] !== 10) { push('info', 'minion', `stats.${key}`, 'Un Sbire a normalement 10 partout ; valeur conservée.'); break; }
  }
  const armure = integer(npc?.defense?.armure);
  if (armure !== null && (armure < 0 || armure > 8)) push('warning', 'armor', 'defense.armure', `Armure ${armure} : l'échelle va de 0 à 8 (5–6 pour les grandes valeurs, 8 réservé aux cas extrêmes).`);
  const weaponIds = new Set((npc.weapons ?? []).map(weapon => weapon.id));
  (npc.capacities ?? []).forEach((capacity, index) => {
    const name = capacity.name?.trim() || `capacité ${index + 1}`;
    const info = codeInfo(capacity.code);
    if (!info) { if (capacity.code) push('warning', 'code', `capacities.${index}.code`, `${name} : code inconnu.`); return; }
    if (tier && info.rank > tier.rank) push('warning', 'rank', `capacities.${index}.code`, `${name} : ${capacity.code} dépasse le rang d'un ${tier.name} (rang ${tier.rank}).`);
    if (capacity.cost?.total !== info.cost) push('warning', 'cost', `capacities.${index}.cost.total`, `${name} : coût ${capacity.cost?.total} au lieu de ${info.cost} pour ${capacity.code}.`);
    (capacity.damage ?? []).forEach((component, position) => {
      if (!['DB', 'VB', 'FIXED'].includes(component?.mode) || !Number.isFinite(component?.value) || component.value < 0) push('warning', 'damage', `capacities.${index}.damage.${position}`, `${name} : composante de dégâts incomplète.`);
      if (component?.mode === 'DB' && !weaponIds.has(component.weaponId)) push('warning', 'weapon', `capacities.${index}.damage.${position}.weaponId`, `${name} : dégâts de base sans arme associée.`);
    });
    if (/réaction/i.test(capacity.usage ?? '') && !capacity.trigger) push('info', 'trigger', `capacities.${index}.trigger`, `${name} : une réaction précise normalement son déclencheur.`);
  });
  balanceDiagnostics(npc).forEach(issue => issues.push(issue));
  return issues;
}

function sectionOf(path) {
  const head = path.split('.')[0];
  return { identity: 'identite', stats: 'caracteristiques', abstract: 'abstrait', derived: 'profil', resources: 'profil', legendaryBreaks: 'profil', passives: 'traits', defense: 'defenses', skills: 'defenses', weapons: 'armes', equipment: 'armes', capacities: 'capacites', totem: 'traits' }[head] ?? 'synthese';
}

/** Liste de contrôle de la synthèse. */
export function npcChecklist(npc) {
  const tier = tierOf(npc);
  const filled = value => !empty(value) && String(value).trim() !== '';
  return [
    { id: 'name', section: 'identite', label: 'Nom', done: filled(npc.identity?.nom) },
    { id: 'tier', section: 'identite', label: 'Tier', done: Boolean(tier), detail: tier?.name ?? '' },
    { id: 'type', section: 'identite', label: 'Type de créature', done: filled(npc.identity?.typeCreature) },
    { id: 'pv', section: 'profil', label: 'PV max', done: filled(npc.derived?.pvMax), detail: filled(npc.derived?.pvMax) ? String(npc.derived.pvMax) : '' },
    { id: 'resources', section: 'profil', label: 'Ressources (A / BA / R)', done: ['actions', 'bonusActions', 'reactions'].every(key => !empty(npc.resources?.[key])) },
    { id: 'weapon', section: 'armes', label: 'Une attaque de base', done: (npc.weapons ?? []).length > 0 || (npc.capacities ?? []).some(capacity => capacity.code === 'AT') },
    { id: 'capacities', section: 'capacites', label: 'Capacités', done: (npc.capacities ?? []).length > 0, detail: `${(npc.capacities ?? []).length}${tierBank(npc)?.capacites ? ` (médiane ${tierBank(npc).capacites})` : ''}` },
    { id: 'directive', section: 'traits', label: 'Directive de combat', done: filled(npc.directive?.description) },
  ];
}

/** Caractéristique dominante (écart ≥ 2), pour les modèles. */
export function dominantStat(npc) {
  const order = ['force', 'agilite', 'esprit', 'social'];
  const scores = order.map(key => [integer(npc?.stats?.[key]) ?? 0, key]).sort((a, b) => b[0] - a[0] || order.indexOf(a[1]) - order.indexOf(b[1]));
  return scores[0][0] - scores[1][0] >= 2 ? scores[0][1] : null;
}

export const RESOURCE_WEIGHT = { actions: 1, bonusActions: 1, reactions: 0.5 };
