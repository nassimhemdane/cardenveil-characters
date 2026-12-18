import { consumeCardenveilAbility } from "./EncounterRules";
import { InitializeCombatantFromStatBlock } from "../Reducers/InitializeCombatantFromStatBlock";

const fixtures = require("../../scripts/cardenveil-test-creatures.cjs");

test.each(["queue", "prisme"])("the demo hydra can actually spend its legendary reserve for %s", id => {
  const hydra = fixtures.find(item => item.Id === "demo-hydre-eclats").Cardenveil;
  const next = consumeCardenveilAbility({ ...hydra, effectiveTurn: 1 }, id);
  expect(next).not.toBeNull();
  expect(next!.combat.legendaryActions.current).toBe(2);
});

test("the demo prism consumes one shard and its manual use", () => {
  const hydra = fixtures.find(item => item.Id === "demo-hydre-eclats").Cardenveil;
  const next = consumeCardenveilAbility({ ...hydra, effectiveTurn: 1 }, "prisme")!;
  expect(next.combat.resources.éclats.current).toBe(4);
  expect(next.abilities.find(ability => ability.id === "prisme")!.limitedUses!.current).toBe(0);
});

test("adding the demo sentinel preserves its initial temporary HP", () => {
  const sentinel = fixtures.find(item => item.Id === "demo-sentinelle-prismatique");
  const state = InitializeCombatantFromStatBlock(sentinel, "demo");
  expect(state.TemporaryHP).toBe(8);
  expect(state.CurrentHP).toBe(84);
});
