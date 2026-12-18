import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { buildAbilityRollOptions, roundAbilityMultiplier } from "./AbilityRoll";

test("utilise la notation Improved Initiative et les alias de caractéristiques sans doubler le bonus", () => {
  const creature = DefaultCardenveilCreature();
  creature.stats.force.score = 18;
  expect(
    buildAbilityRollOptions(
      creature,
      { formula: "1d8 + FOR", associatedStat: "force" } as any,
      "nearest",
      false
    )?.modifier
  ).toBe(4);
  expect(
    buildAbilityRollOptions(
      creature,
      { formula: "1d8 + FOR" } as any,
      "nearest",
      false
    )?.modifier
  ).toBe(4);
  expect(
    buildAbilityRollOptions(
      creature,
      { formula: "1d8 - FOR" } as any,
      "nearest",
      false
    )?.modifier
  ).toBe(-4);
  expect(
    buildAbilityRollOptions(
      creature,
      { formula: "+3" } as any,
      "nearest",
      false
    )
  ).toMatchObject({ count: 1, sides: 20, modifier: 3 });
  expect(
    buildAbilityRollOptions(
      creature,
      { formula: "2d6!6-2" } as any,
      "nearest",
      false
    )
  ).toMatchObject({ count: 2, sides: 6, modifier: -2, exploding: true });
});

test("calcule formule, caractéristique, multiplicateur et bonus fixe", () => {
  const creature = DefaultCardenveilCreature();
  creature.stats.force.score = 18;
  const ability: any = {
    formula: "2d6-1",
    associatedStat: "force",
    multiplier: 1.5,
    fixedBonus: 2
  };
  const options = buildAbilityRollOptions(creature, ability, "nearest", false)!;
  expect(options.count).toBe(2);
  expect(options.sides).toBe(6);
  expect(options.modifier).toBe(7); // -1 + round(4 × 1,5) + 2
});

test("rend l'arrondi configurable et refuse une formule partielle", () => {
  expect(roundAbilityMultiplier(-1.5, "floor")).toBe(-2);
  expect(roundAbilityMultiplier(-1.5, "ceil")).toBe(-1);
  expect(roundAbilityMultiplier(-1.5, "truncate")).toBe(-1);
  expect(
    buildAbilityRollOptions(
      DefaultCardenveilCreature(),
      { formula: "2d6 + 3 texte" } as any,
      "nearest",
      false
    )
  ).toBeNull();
});
