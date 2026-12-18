import { CardenveilAbility, CardenveilCreature, CardenveilEffect, CreatureCategory } from "../../common/CardenveilCreature";

export type CardenveilPhase = "gm" | "players";
export interface PhaseState { round: number; phase: CardenveilPhase; actedCreatureIds: string[]; history: Array<Omit<PhaseState, "history">>; }
export const DefaultPhaseState = (): PhaseState => ({ round: 1, phase: "gm", actedCreatureIds: [], history: [] });

const snapshot = (state: PhaseState): Omit<PhaseState, "history"> => ({
  round: state.round, phase: state.phase, actedCreatureIds: [...state.actedCreatureIds]
});
export function nextPhase(state: PhaseState): PhaseState {
  const history = [...state.history, snapshot(state)];
  return state.phase === "gm"
    ? { round: state.round, phase: "players", actedCreatureIds: [], history }
    : { round: state.round + 1, phase: "gm", actedCreatureIds: [], history };
}
export function previousPhase(state: PhaseState): PhaseState {
  const prior = state.history[state.history.length - 1];
  return prior ? { ...prior, actedCreatureIds: [...prior.actedCreatureIds], history: state.history.slice(0, -1) } : state;
}

export interface ActionEconomy { action: number; bonusAction: number; reaction: number; movementRemaining: number; movementUses: number; }
export type SpendableAction = "action" | "bonusAction" | "reaction";
export function spendAction(economy: ActionEconomy, requested: SpendableAction): ActionEconomy | null {
  const next = { ...economy };
  if (next[requested] > 0) { next[requested]--; return next; }
  if (requested === "bonusAction" && next.action > 0) { next.action--; return next; }
  if (requested === "reaction") {
    if (next.bonusAction > 0) { next.bonusAction--; return next; }
    if (next.action > 0) { next.action--; return next; }
  }
  return null;
}
export function resetActionEconomy(speed: number, category: CreatureCategory = "standard"): ActionEconomy {
  const swarmBonus = category === "essaim-majeur" ? 1 : 0;
  return { action: 1 + swarmBonus, bonusAction: 1, reaction: 1, movementRemaining: speed, movementUses: 1 };
}

export const abilityIsUnlocked = (ability: CardenveilAbility, effectiveTurn: number): boolean =>
  effectiveTurn >= ability.tier;

export function rollTierAvailability(rollD20: () => number): { roll: number; dc: 10; available: boolean } {
  const roll = rollD20();
  return { roll, dc: 10, available: roll >= 10 };
}

export function triggerIsReady(
  ability: CardenveilAbility,
  context: { round: number; hpCurrent: number; hpMaximum: number; conditions: string[]; event?: string }
): boolean {
  const trigger = ability.trigger;
  if (!trigger) return true;
  if (trigger.round !== undefined && context.round < trigger.round) return false;
  if (trigger.hpPercentAtMost !== undefined && context.hpMaximum > 0 &&
      context.hpCurrent / context.hpMaximum * 100 > trigger.hpPercentAtMost) return false;
  if (trigger.condition && !context.conditions.includes(trigger.condition)) return false;
  if (trigger.event && trigger.event !== context.event && !trigger.confirmed) return false;
  return true;
}

export interface DamageInput { amount: number; temporaryHp: number; currentHp: number; parade: number; armor: number; deflection?: number; resistance?: boolean; vulnerability?: boolean; immune?: boolean; ignoreParade?: boolean; ignoreArmor?: boolean; ignoreDeflection?: boolean; }
export interface DamageResult { incoming: number; afterParade: number; afterArmor: number; afterDeflection: number; finalDamage: number; temporaryAbsorbed: number; hpDamage: number; temporaryHp: number; currentHp: number; }
export function mitigateDamage(input: DamageInput): DamageResult {
  const incoming = Math.max(0, input.amount);
  if (input.immune) return { incoming, afterParade: 0, afterArmor: 0, afterDeflection: 0, finalDamage: 0, temporaryAbsorbed: 0, hpDamage: 0, temporaryHp: input.temporaryHp, currentHp: input.currentHp };
  const afterParade = Math.max(0, incoming - (input.ignoreParade ? 0 : Math.max(0, input.parade)));
  const afterArmor = Math.max(0, afterParade - (input.ignoreArmor ? 0 : Math.max(0, input.armor)));
  const afterDeflection = Math.max(0, afterArmor - (input.ignoreDeflection ? 0 : Math.max(0, input.deflection || 0)));
  let finalDamage = afterDeflection;
  if (input.resistance) finalDamage = Math.floor(finalDamage / 2);
  if (input.vulnerability) finalDamage *= 2;
  const temporaryAbsorbed = Math.min(input.temporaryHp, finalDamage);
  const hpDamage = finalDamage - temporaryAbsorbed;
  return { incoming, afterParade, afterArmor, afterDeflection, finalDamage, temporaryAbsorbed, hpDamage,
    temporaryHp: input.temporaryHp - temporaryAbsorbed,
    currentHp: Math.max(0, input.currentHp - hpDamage) };
}

export function hasDamageType(types: string[], requestedType: string): boolean {
  const normalized = requestedType.trim().toLocaleLowerCase("fr");
  return normalized.length > 0 && types.some(type => type.trim().toLocaleLowerCase("fr") === normalized);
}

export function tickEffects(
  effects: CardenveilEffect[], trigger: CardenveilEffect["expiration"], actorId?: string
): CardenveilEffect[] {
  return effects.flatMap(effect => {
    const actorMatches = trigger === "target-turn" ? effect.targetId === actorId
      : trigger === "source-turn" ? effect.sourceId === actorId : true;
    if (effect.expiration !== trigger || !actorMatches || effect.duration === null) return [effect];
    const duration = effect.duration - 1;
    return duration > 0 ? [{ ...effect, duration }] : [];
  });
}

export function adjustCustomResource(
  resource: { current: number; maximum: number }, delta: number, allowNegative = false
): { current: number; maximum: number } {
  return { ...resource, current: Math.min(resource.maximum,
    allowNegative ? resource.current + delta : Math.max(0, resource.current + delta)) };
}

export type AbilityRechargeTiming = "turn" | "round" | "encounter";

/** Recharge uniquement les valeurs explicitement configurées par le MJ. */
export function rechargeLimitedUses(
  creature: CardenveilCreature,
  timing: AbilityRechargeTiming
): CardenveilCreature {
  let changed = false;
  const abilities = creature.abilities.map(ability => {
    const uses = ability.limitedUses;
    if (!uses || uses.recharge !== timing || uses.current === uses.maximum) return ability;
    changed = true;
    return { ...ability, limitedUses: { ...uses, current: uses.maximum } };
  });
  return changed ? { ...creature, abilities } : creature;
}

export function consumeCardenveilAbility(
  creature: CardenveilCreature,
  abilityId: string,
  allowAnticipated = false,
  triggerContext?: Parameters<typeof triggerIsReady>[1]
): CardenveilCreature | null {
  const ability = creature.abilities.find(candidate => candidate.id === abilityId);
  if (!ability || !abilityIsUnlocked(ability, creature.effectiveTurn)) return null;
  if (triggerContext && !triggerIsReady(ability, triggerContext)) return null;
  if (ability.limitedUses && ability.limitedUses.current <= 0) return null;

  let actionEconomy = creature.actionEconomy;
  let combat = creature.combat;
  const spendable = ability.actionType === "action" ? "action"
    : ability.actionType === "bonus" ? "bonusAction"
    : ability.actionType === "reaction" ? "reaction" : null;
  if (spendable) {
    const spent = spendAction(actionEconomy, spendable);
    if (!spent) return null;
    actionEconomy = spent;
  } else if (ability.actionType === "legendaire" || ability.actionType === "reaction-legendaire") {
    const key = ability.actionType === "legendaire" ? "legendaryActions" : "legendaryReactions";
    const reserve = combat[key];
    if (reserve.current <= 0) return null;
    combat = { ...combat, [key]: { ...reserve, current: reserve.current - 1 } };
  }

  const resources = { ...combat.resources };
  for (const [name, amount] of Object.entries(ability.resourceCost || {})) {
    const resource = resources[name];
    if (!resource || (!allowAnticipated && resource.current < amount)) return null;
    resources[name] = adjustCustomResource(resource, -amount, allowAnticipated);
  }
  combat = { ...combat, resources };
  const abilities = creature.abilities.map(candidate => candidate.id !== abilityId || !candidate.limitedUses
    ? candidate : { ...candidate, limitedUses: { ...candidate.limitedUses, current: candidate.limitedUses.current - 1 } });
  return { ...creature, combat, actionEconomy, abilities };
}
