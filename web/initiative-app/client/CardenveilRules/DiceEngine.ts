import { Dice } from "../Rules/Dice";

export interface RandomSource {
  nextInt(minimum: number, maximum: number): number;
}
export class MathRandomSource implements RandomSource {
  nextInt(minimum: number, maximum: number): number {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
  }
}

export interface CardenveilRollOptions {
  count: number;
  sides: number;
  modifier?: number;
  exploding?: boolean;
  criticalThreshold?: number;
  maximumCriticals?: number;
  allowNegative?: boolean;
}

export interface CardenveilRollResult {
  dice: number[];
  explosions: number[];
  modifier: number;
  total: number;
}

export function rollCardenveilDice(
  options: CardenveilRollOptions,
  random: RandomSource = new MathRandomSource()
): CardenveilRollResult {
  if (!Number.isInteger(options.count) || options.count < 1)
    throw new Error("Le nombre de dés doit être positif.");
  if (!Number.isInteger(options.sides) || options.sides < 2)
    throw new Error("Le dé doit avoir au moins deux faces.");
  const threshold = options.criticalThreshold ?? options.sides;
  const modifier = options.modifier ?? 0;
  const expression = `${options.count}d${options.sides}${
    options.exploding ? `!${threshold}` : ""
  }${modifier >= 0 ? "+" : ""}${modifier}`;
  const result = Dice.RollDiceExpression(
    expression,
    sides => random.nextInt(1, sides),
    options.maximumCriticals ?? 100
  );
  const dice = result.Rolls;
  const explosions = result.Explosions;
  const rawTotal = result.Total;
  return {
    dice,
    explosions,
    modifier,
    total: options.allowNegative ? rawTotal : Math.max(0, rawTotal)
  };
}

export type NpcAttackOutcome = "miss" | "normal" | "critical";
export interface NpcAttackResult extends CardenveilRollResult {
  triggerDie: number;
  outcome: NpcAttackOutcome;
  resolvedDice: number[];
}

/** Le dé le plus à gauche décide; MISS met tous les dés à 1, CRIT à leur maximum. */
export function rollNpcTargetedAttack(
  options: CardenveilRollOptions & {
    missThreshold: number;
    criticalThreshold: number;
  },
  random: RandomSource = new MathRandomSource()
): NpcAttackResult {
  const base = rollCardenveilDice({ ...options, exploding: false }, random);
  const triggerDie = base.dice[0];
  const outcome: NpcAttackOutcome =
    triggerDie <= options.missThreshold
      ? "miss"
      : triggerDie >= options.criticalThreshold
      ? "critical"
      : "normal";
  const resolvedDice =
    outcome === "miss"
      ? base.dice.map(() => 1)
      : outcome === "critical"
      ? base.dice.map(() => options.sides)
      : base.dice;
  const rawTotal = resolvedDice.reduce((a, b) => a + b, base.modifier);
  return {
    ...base,
    triggerDie,
    outcome,
    resolvedDice,
    total: options.allowNegative ? rawTotal : Math.max(0, rawTotal)
  };
}

/** Avantage PNJ: 3 jets au niveau 1, puis +2 jets par niveau supplémentaire. */
export function rollNpcWithAdvantage<T>(
  advantageLevel: number,
  roller: () => T,
  score: (result: T) => number
): { all: T[]; retained: T } {
  const count =
    advantageLevel <= 0 ? 1 : 3 + Math.max(0, advantageLevel - 1) * 2;
  const all = Array.from({ length: count }, roller);
  return {
    all,
    retained: all.reduce((best, value) =>
      score(value) > score(best) ? value : best
    )
  };
}

export type NpcEdgeSelection = "normal" | "best" | "worst";

/** Avantage et désavantage s'annulent niveau par niveau avant de lancer les jets complets. */
export function rollNpcWithEdge<T>(
  advantageLevel: number,
  disadvantageLevel: number,
  roller: () => T,
  score: (result: T) => number
): { all: T[]; retained: T; selection: NpcEdgeSelection } {
  const netLevel =
    Math.trunc(advantageLevel || 0) - Math.trunc(disadvantageLevel || 0);
  const magnitude = Math.abs(netLevel);
  const count = magnitude === 0 ? 1 : 3 + Math.max(0, magnitude - 1) * 2;
  const all = Array.from({ length: count }, roller);
  const selection: NpcEdgeSelection =
    netLevel > 0 ? "best" : netLevel < 0 ? "worst" : "normal";
  const retained = all.reduce((selected, value) => {
    if (selection === "worst")
      return score(value) < score(selected) ? value : selected;
    return score(value) > score(selected) ? value : selected;
  });
  return { all, retained, selection };
}
