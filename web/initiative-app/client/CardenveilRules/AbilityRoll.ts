import {
  CardenveilAbility,
  CardenveilCreature,
  cardenveilModifier
} from "../../common/CardenveilCreature";
import { CardenveilRollOptions } from "./DiceEngine";
import { Dice } from "../Rules/Dice";

export type MultiplierRounding = "nearest" | "floor" | "ceil" | "truncate";

export function roundAbilityMultiplier(
  value: number,
  rounding: string
): number {
  if (rounding === "floor") return Math.floor(value);
  if (rounding === "ceil") return Math.ceil(value);
  if (rounding === "truncate") return Math.trunc(value);
  return Math.round(value);
}

export function buildAbilityRollOptions(
  creature: CardenveilCreature,
  ability: CardenveilAbility,
  rounding: string,
  allowNegative: boolean
):
  | (CardenveilRollOptions & {
      missThreshold: number;
      criticalThreshold: number;
    })
  | null {
  const aliases = {
    FOR: "force",
    AGI: "agilite",
    ESP: "esprit",
    SOC: "social"
  } as const;
  let associatedStat = ability.associatedStat;
  let statSign = 1;
  const expression = ability.formula
    ?.trim()
    .replace(/([+-])\s*(FOR|AGI|ESP|SOC)\b/gi, (_term, sign, alias) => {
      associatedStat = associatedStat || aliases[alias.toUpperCase()];
      statSign = sign === "-" ? -1 : 1;
      return `${sign}0`;
    });
  const match = expression?.match(Dice.ValidDicePattern);
  if (!match) return null;
  const formulaModifier = Number(
    (match[5] || match[4] || "0").replace(/\s/g, "")
  );
  const statModifier = associatedStat
    ? cardenveilModifier(creature.stats[associatedStat])
    : 0;
  const multipliedStat = associatedStat
    ? statSign *
      roundAbilityMultiplier(statModifier * (ability.multiplier ?? 1), rounding)
    : 0;
  return {
    count: Number(match[1] || 1),
    sides: Number(match[2] || 20),
    exploding: expression!.includes("!"),
    modifier: formulaModifier + (ability.fixedBonus || 0) + multipliedStat,
    missThreshold: ability.roll?.missThreshold ?? creature.combat.missThreshold,
    criticalThreshold:
      ability.roll?.criticalThreshold ??
      (match[3] ? Number(match[3]) : creature.combat.criticalThreshold),
    allowNegative
  };
}
