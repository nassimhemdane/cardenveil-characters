import { CardenveilStatName, CardenveilCreature, cardenveilModifier } from "../../common/CardenveilCreature";

export type CardenveilSaveSkill = "athletisme" | "acrobaties" | "arcanes" | "perspicacite" | "resilience" | string;
export const DefaultSaveStat: Record<string, CardenveilStatName> = {
  athletisme: "force", acrobaties: "agilite", arcanes: "esprit",
  perspicacite: "social", resilience: "force", discretion: "agilite", escamotage: "agilite",
  investigation: "esprit", perception: "esprit", culture: "esprit", nature: "esprit", survie: "esprit",
  persuasion: "social", tromperie: "social", intimidation: "social", representation: "social", dressage: "social"
};

export function getSaveBonus(
  creature: CardenveilCreature,
  skill: CardenveilSaveSkill,
  trained?: boolean,
  override?: number
): number {
  const skillState = creature.skills[skill];
  const resolvedOverride = override ?? skillState?.overrideBonus;
  if (resolvedOverride !== undefined) return resolvedOverride;
  const statName = DefaultSaveStat[skill] || "esprit";
  const modifier = cardenveilModifier(creature.stats[statName]);
  return (trained ?? skillState?.trained ?? false) ? modifier * 2 : modifier;
}
