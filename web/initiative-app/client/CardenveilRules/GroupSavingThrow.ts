import { CardenveilCreature } from "../../common/CardenveilCreature";
import { CardenveilSaveSkill, getSaveBonus } from "./SavingThrows";

export interface GroupSaveTarget {
  id: string;
  name: string;
  creature: CardenveilCreature;
}
export interface GroupSaveResult {
  id: string;
  name: string;
  die: number;
  bonus: number;
  total: number;
  success: boolean;
}

export function resolveGroupSavingThrow(
  targets: GroupSaveTarget[],
  skill: CardenveilSaveSkill,
  dc: number,
  manualBonus?: number,
  random: () => number = Math.random
): GroupSaveResult[] {
  const swarms = new Map<string, number>();
  return targets.map(target => {
    const group =
      target.creature.npcGroupId ?? target.creature.npcDefinition?.id;
    const collective = target.creature.npcDefinition?.identity?.tier === 1;
    const die =
      collective && swarms.has(group)
        ? swarms.get(group)!
        : Math.floor(random() * 20) + 1;
    if (collective) swarms.set(group, die);
    const bonus = getSaveBonus(target.creature, skill, undefined, manualBonus);
    const total = die + bonus;
    return {
      id: target.id,
      name: target.name,
      die,
      bonus,
      total,
      success: total >= dc
    };
  });
}
