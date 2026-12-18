import { DefaultCardenveilPlayerState } from "../../common/CardenveilCreature";
import { movePlayerCard } from "./PlayerResourcesPanel";

test("déplace une carte entre la pioche, la main et les zones de suivi", () => {
  const state = DefaultCardenveilPlayerState();
  state.cards.drawPile = [{ id: "coeur-1", name: "Élan", suit: "coeur" }];

  const inHand = movePlayerCard(state, "coeur-1", "drawPile", "hand");
  expect(inHand.cards.drawPile).toEqual([]);
  expect(inHand.cards.hand.map(card => card.name)).toEqual(["Élan"]);

  const used = movePlayerCard(inHand, "coeur-1", "hand", "used");
  expect(used.cards.hand).toEqual([]);
  expect(used.cards.used).toHaveLength(1);
});

test("ignore un déplacement de carte inconnue", () => {
  const state = DefaultCardenveilPlayerState();
  expect(movePlayerCard(state, "absente", "hand", "discard")).toBe(state);
});
