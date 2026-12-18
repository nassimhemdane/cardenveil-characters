import {
  defaultGmHand,
  drawNpcRound,
  GmCard,
  payNpcCards,
  spendNpcResources
} from "../../common/NpcEncounter";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { payNativeAbility, spendNativeBreak } from "./NativeNpcActions";

const card = (
  id: string,
  value: number,
  color: "red" | "black" = "red"
): GmCard => ({ id, value, color });
test("plafond AVANT pioche et pas de deuxième pioche au même round", () => {
  const state = {
    ...defaultGmHand(),
    hand: [card("a", 4), card("b", 5), card("c", 6)],
    deck: [card("d", 7), card("e", 8)]
  };
  expect(drawNpcRound(state, 1, 2, [], 1)).toBeNull();
  const next = drawNpcRound(state, 1, 2, ["a"], 1);
  expect(next.hand).toHaveLength(4);
  expect(next.discard).toEqual([card("a", 4)]);
  expect(drawNpcRound(next, 1, 0, ["b", "c"], 1)).toBeNull();
});

test("paiement par somme et couleur, sans modifier la main originale", () => {
  const state = {
    ...defaultGmHand(),
    hand: [card("a", 3), card("b", 2), card("c", 9, "black")]
  };
  expect(payNpcCards(state, { total: 4, color: "red" }, ["c"])).toBeNull();
  expect(payNpcCards(state, { total: 4 }, ["a", "a"])).toBeNull();
  expect(payNpcCards(state, { total: 4 }, ["missing"])).toBeNull();
  expect(payNpcCards(state, null, [])).toBeNull();
  expect(payNpcCards(state, { total: 0 }, [])).toBe(state);
  expect(
    payNpcCards(state, { total: 4, color: "red" }, ["a", "b"]).hand
  ).toEqual([card("c", 9, "black")]);
  expect(state.hand).toHaveLength(3);
});

test("plusieurs ressources : usage ne facture pas une seconde action", () => {
  const creature = NpcToStatBlock({
    identity: { tier: 4 },
    resources: { actions: 2, bonusActions: 1, reactions: 1 }
  }).Cardenveil;
  const next = payNativeAbility(
    creature,
    {
      usage: "Action",
      resourceCost: { actions: 2, bonusActions: 1 },
      cost: { total: 0 }
    },
    defaultGmHand(),
    []
  );
  expect(next.creature.actionEconomy).toMatchObject({
    action: 0,
    bonusAction: 0,
    reaction: 1
  });
  expect(creature.actionEconomy.action).toBe(2);
  expect(spendNpcResources({ action: null }, { actions: 1 })).toBeNull();
  expect(
    spendNpcResources(
      { action: 1, bonusAction: 0, reaction: 0 },
      { reactions: 1 }
    )
  ).toMatchObject({ action: 0 });
});

test("rupture : bonus OU réaction et sacrifice complémentaire confirmé", () => {
  const creature = NpcToStatBlock({
    identity: { tier: 3 },
    legendaryBreaks: { sacrificeSupplementaire: "Briser son bouclier" }
  }).Cardenveil;
  expect(spendNativeBreak(creature, "reaction")).toBeNull();
  const next = spendNativeBreak(creature, "reaction", true);
  expect(next.actionEconomy).toMatchObject({
    action: 1,
    bonusAction: 1,
    reaction: 0
  });
  expect(next.combat.legendaryBreaks.current).toBe(0);
  expect(spendNativeBreak(next, "bonusAction", true)).toBeNull();
});
