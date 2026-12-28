// Répartition automatique du profil abstrait d'une créature, en trois niveaux :
//   1. l'équivalent joueurs donne les totaux : 200 PV, 20 d6 par round et 1,5 d'économie d'action par joueur ;
//   2. la jauge résistance ↔ dégâts échange des PV contre des d6, et l'économie d'action devient des
//      Actions, Bonus Actions et Réactions ;
//   3. le budget de dégâts est partagé entre ces ressources, et la somme redonne le budget.
// Chaque valeur calculée peut être fixée à la main : elle est alors notée dans `abstract.repartition.manuel`
// et le calcul la respecte. Sans `abstract.repartition`, rien n'est automatique (créatures existantes).
// Fonctions pures, sauf applyDistribution qui écrit dans la fiche. Arrondis à l'inférieur.
import { integer } from './numbers.js';
import { offensiveBudget, vitality } from './balance.js';

export const PER_PLAYER = Object.freeze({ pv: 200, d6: 20, economy: 1.5 });
export const GAUGE_LIMIT = 50;
export const DEFAULT_ACTION_SHARE = 70;
export const REACTION_WEIGHT = 0.5; // §5.1 : une réaction compte pour moitié dans le budget par round.

const UNIT_PATHS = { action: 'abstract.budgetOffensif.action', bonusAction: 'abstract.budgetOffensif.bonusAction', reaction: 'abstract.budgetOffensif.reaction' };
const RESOURCE_PATHS = { actions: 'resources.actions', bonusActions: 'resources.bonusActions', reactions: 'resources.reactions' };
/** Champs calculés, qu'une saisie manuelle fixe. */
export const MANAGED_PATHS = Object.freeze(['abstract.budgetVitalite', ...Object.values(RESOURCE_PATHS), ...Object.values(UNIT_PATHS), 'derived.pvMax']);

export const newDistribution = () => ({ jauge: 0, partActions: DEFAULT_ACTION_SHARE, degats: null, manuel: [] });

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);
const empty = value => value === null || value === undefined || value === '';
const read = (object, path) => path.split('.').reduce((node, key) => node?.[key], object);
const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const floor = value => Math.floor(value + 1e-9);

/** Répartition active : { jauge, partActions, degats, manuel }, ou null. */
export function distributionOf(npc) {
  const stored = npc?.abstract?.repartition;
  if (!isObject(stored) || positive(npc.abstract.equivalentPj) === null) return null;
  return {
    jauge: clamp(stored.jauge ?? 0, -GAUGE_LIMIT, GAUGE_LIMIT),
    partActions: clamp(stored.partActions ?? DEFAULT_ACTION_SHARE, 0, 100),
    degats: typeof stored.degats === 'number' && stored.degats >= 0 ? stored.degats : null,
    manuel: Array.isArray(stored.manuel) ? stored.manuel.filter(path => MANAGED_PATHS.includes(path)) : [],
  };
}

/** Niveau 1 : totaux d'un équivalent joueurs. */
export const totalsFor = players => ({ pv: floor(PER_PLAYER.pv * players), d6: floor(PER_PLAYER.d6 * players), economy: PER_PLAYER.economy * players });

/**
 * Économie d'action : 1 avec une Action, une Bonus Action et une Réaction ; +1 par Action, +0,5 par Bonus
 * Action ou Réaction en plus. Sous ce socle : 0,75 s'il manque l'une des deux, 0,5 pour une Action seule.
 */
export function actionEconomy({ actions, bonusActions, reactions }) {
  const extra = count => (count >= 1 ? 0.5 * (count - 1) : -0.25);
  return actions + extra(bonusActions) + extra(reactions);
}

/**
 * Ressources qui atteignent une économie sans la dépasser : Actions jusqu'à 3, puis une Réaction et une
 * Bonus Action, puis Actions jusqu'à 5, puis Réactions et Bonus Actions en alternance.
 */
export function resourcesFor(economy) {
  const target = economy + 1e-9;
  if (target < 0.75) return { actions: 1, bonusActions: 0, reactions: 0 };
  if (target < 1) return { actions: 1, bonusActions: 0, reactions: 1 };
  const result = { actions: 1, bonusActions: 1, reactions: 1 };
  for (let reached = 1; ;) {
    const support = result.reactions <= result.bonusActions ? 'reactions' : 'bonusActions';
    const next = result.actions < 3 || (result.actions < 5 && result.bonusActions + result.reactions >= 4) ? 'actions' : support;
    reached += next === 'actions' ? 1 : 0.5;
    if (reached > target) return result;
    result[next] += 1;
  }
}

/**
 * Niveau 3 : partage d'un budget en budgets unitaires (d6), par pas de 0,5, dont la somme pondérée par les
 * ressources redonne exactement le budget (à défaut, par centièmes, sans le dépasser).
 * @param counts { action, bonusAction, reaction } utilisations par round
 * @param fixed budgets unitaires fixés à la main
 */
export function splitDamage(total, counts, share = DEFAULT_ACTION_SHARE, fixed = {}) {
  const weight = { action: counts.action, bonusAction: counts.bonusAction, reaction: REACTION_WEIGHT * counts.reaction };
  const units = { action: 0, bonusAction: 0, reaction: 0, ...fixed };
  const spent = Object.keys(fixed).reduce((sum, key) => sum + fixed[key] * weight[key], 0);
  const remaining = Math.max(0, total - spent);
  const free = Object.keys(weight).filter(key => !(key in fixed) && weight[key] > 0);
  if (!free.length || !remaining) return units;
  const parts = { action: share, bonusAction: (100 - share) / 2, reaction: (100 - share) / 2 };
  const sum = free.reduce((value, key) => value + parts[key], 0);
  const target = Object.fromEntries(free.map(key => [key, remaining * (sum ? parts[key] / sum : 1 / free.length)]));

  // La première ressource libre (l'Action si possible) absorbe le reste ; les autres varient autour de leur part.
  const [last, ...others] = free;
  let best = null;
  (function explore(index, chosen, left) {
    if (index === others.length) {
      const unit = left / weight[last];
      const rounded = Math.round(unit * 2) / 2;
      if (unit < -1e-9 || Math.abs(unit - rounded) > 1e-6) return;
      const candidate = { ...chosen, [last]: Math.max(0, rounded) };
      const gap = free.reduce((value, key) => value + Math.abs(candidate[key] * weight[key] - target[key]), 0);
      if (!best || gap < best.gap - 1e-9) best = { gap, candidate };
      return;
    }
    const key = others[index];
    const center = Math.floor(target[key] / weight[key] * 2);
    for (let step = Math.max(0, center - 6); step <= center + 6; step += 1) explore(index + 1, { ...chosen, [key]: step / 2 }, left - step / 2 * weight[key]);
  })(0, {}, remaining);
  return { ...units, ...(best?.candidate ?? Object.fromEntries(free.map(key => [key, floor(target[key] / weight[key] * 100) / 100]))) };
}

/** Budget de dégâts par round : fixé à la main, sinon celui de la jauge. */
export function damageTotal(npc) {
  const distribution = distributionOf(npc);
  if (!distribution) return null;
  return distribution.degats ?? floor(totalsFor(npc.abstract.equivalentPj).d6 * (100 + distribution.jauge) / 100);
}

/** Écrit dans la fiche toutes les valeurs calculées qui ne sont pas fixées à la main. */
export function applyDistribution(npc) {
  const distribution = distributionOf(npc);
  if (!distribution) return npc;
  const manual = path => distribution.manuel.includes(path) && !empty(read(npc, path));
  const totals = totalsFor(npc.abstract.equivalentPj);
  if (!isObject(npc.resources)) npc.resources = {};
  if (!isObject(npc.derived)) npc.derived = {};
  if (!isObject(npc.abstract.budgetOffensif)) npc.abstract.budgetOffensif = {};
  if (!manual('abstract.budgetVitalite')) npc.abstract.budgetVitalite = Math.max(1, floor(totals.pv * (100 - distribution.jauge) / 100));
  const resources = resourcesFor(totals.economy);
  for (const [key, path] of Object.entries(RESOURCE_PATHS)) if (!manual(path)) npc.resources[key] = resources[key];
  const counts = { action: integer(npc.resources.actions) ?? 0, bonusAction: integer(npc.resources.bonusActions) ?? 0, reaction: integer(npc.resources.reactions) ?? 0 };
  const fixed = Object.fromEntries(Object.entries(UNIT_PATHS).filter(([, path]) => manual(path)).map(([key, path]) => [key, Number(read(npc, path))]));
  Object.assign(npc.abstract.budgetOffensif, splitDamage(damageTotal(npc), counts, distribution.partActions, fixed));
  npc.abstract.budgetOffensif.global = offensiveBudget(npc).global;
  if (!manual('derived.pvMax')) npc.derived.pvMax = vitality(npc).final;
  return npc;
}

const setPath = (target, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((node, key) => node[key], target)[last] = value;
};
const copy = value => JSON.parse(JSON.stringify(value));

/**
 * Modifications à enregistrer quand une saisie touche une valeur calculée : la valeur est fixée ; vidée, ou
 * ramenée à la valeur calculée, elle redevient automatique.
 */
export function withLocks(npc, changes) {
  const distribution = distributionOf(npc);
  const touched = changes.filter(change => MANAGED_PATHS.includes(change.path));
  if (!distribution || !touched.length || changes.some(change => change.path.startsWith('abstract.repartition'))) return changes;
  const paths = touched.map(change => change.path);
  const kept = distribution.manuel.filter(path => !paths.includes(path));
  const automatic = copy(npc);
  changes.filter(change => !paths.includes(change.path)).forEach(change => setPath(automatic, change.path, change.value));
  automatic.abstract.repartition = { ...distribution, manuel: kept };
  applyDistribution(automatic);
  const locked = touched.filter(change => !empty(change.value) && Number(change.value) !== read(automatic, change.path)).map(change => change.path);
  return [...changes, { path: 'abstract.repartition', value: { ...distribution, manuel: [...kept, ...new Set(locked)] } }];
}

/** Fiche remplacée d'un bloc (import fusionné) : les valeurs calculées qu'elle change sont fixées. */
export function withSheetLocks(before, next) {
  if (!distributionOf(before) || !distributionOf(next) || JSON.stringify(before.abstract.repartition) !== JSON.stringify(next.abstract.repartition)) return next;
  const changes = MANAGED_PATHS.filter(path => read(before, path) !== read(next, path)).map(path => ({ path, value: read(next, path) }));
  const result = copy(next);
  withLocks(before, changes).filter(change => change.path === 'abstract.repartition').forEach(change => setPath(result, change.path, change.value));
  return result;
}
