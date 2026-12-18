import { CardenveilCreature } from "../../common/CardenveilCreature";
import { NativeObject } from "../../common/CardenveilNpc";
import {
  GmHandState,
  payNpcCards,
  spendNpcResources
} from "../../common/NpcEncounter";

export function nativeActionCost(ability: NativeObject): NativeObject | null {
  if (ability.resourceCost != null) return ability.resourceCost;
  if (ability.usage === "Action") return { actions: 1 };
  if (ability.usage === "Bonus Action") return { bonusActions: 1 };
  if (["Réaction", "Reaction"].includes(ability.usage)) return { reactions: 1 };
  return null;
}

export function payNativeAbility(
  creature: CardenveilCreature,
  ability: NativeObject,
  hand: GmHandState,
  cardIds: string[],
  manualCost = false
): { creature: CardenveilCreature; hand: GmHandState } | null {
  const cost = nativeActionCost(ability);
  if (!cost) return null;
  const economy = spendNpcResources(creature.actionEconomy, cost);
  const nextHand = payNpcCards(
    hand,
    ability.cost?.total != null
      ? ability.cost
      : manualCost
      ? { total: 0 }
      : null,
    cardIds
  );
  if (!economy || !nextHand) return null;
  return {
    creature: {
      ...creature,
      actionEconomy: economy as typeof creature.actionEconomy
    },
    hand: nextHand
  };
}

export function spendNativeBreak(
  creature: CardenveilCreature,
  resource: "bonusAction" | "reaction",
  sacrificeConfirmed = false
): CardenveilCreature | null {
  const reserve = creature.combat.legendaryBreaks;
  if (
    reserve.current == null ||
    reserve.current < 1 ||
    creature.actionEconomy[resource] == null ||
    creature.actionEconomy[resource] < 1
  )
    return null;
  const sacrifice =
    creature.npcDefinition?.legendaryBreaks?.sacrificeSupplementaire;
  if (sacrifice != null && !sacrificeConfirmed) return null;
  return {
    ...creature,
    actionEconomy: {
      ...creature.actionEconomy,
      [resource]: creature.actionEconomy[resource] - 1
    },
    combat: {
      ...creature.combat,
      legendaryBreaks: { ...reserve, current: reserve.current - 1 }
    }
  };
}

export const npcGroup = (creature: CardenveilCreature) =>
  creature.npcGroupId ?? creature.npcDefinition?.id;
