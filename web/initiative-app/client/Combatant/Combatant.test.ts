import { StatBlock } from "../../common/StatBlock";
import { Encounter } from "../Encounter/Encounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { addCombatantFromStatBlock } from "../test/addCombatant";
import { buildEncounter } from "../test/buildEncounter";
import { ToPlayerViewCombatantState } from "./ToPlayerViewCombatantState";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";

describe("Combatant", () => {
  let encounter: Encounter;
  beforeEach(() => {
    InitializeTestSettings();
    encounter = buildEncounter();
  });

  test("player view reveals armor instead of legacy AC only when requested", () => {
    const creature = DefaultCardenveilCreature();
    creature.combat.passiveArmor = 4;
    const combatant = addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(), AC: { Value: 99, Notes: "legacy" }, Cardenveil: creature
    });
    expect(ToPlayerViewCombatantState(combatant).AC).toBeUndefined();
    combatant.RevealedAC(true);
    expect(ToPlayerViewCombatantState(combatant).AC).toBe(4);
    combatant.StatBlock({ ...combatant.StatBlock(), Cardenveil: { ...creature,
      combat: { ...creature.combat, passiveArmor: 0 }
    } });
    expect(ToPlayerViewCombatantState(combatant).AC).toBe(0);
  });

  test("Should have its Max HP set from the statblock", () => {
    const combatant = addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" }
    });

    expect(combatant.MaxHP()).toBe(10);
  });

  test("Should update its Max HP when its statblock is updated", () => {
    const combatant = addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(),
      Player: "player"
    });

    combatant.StatBlock({
      ...StatBlock.Default(),
      HP: { Value: 15, Notes: "" }
    });
    expect(combatant.MaxHP()).toBe(15);
  });

  test("Should notify the encounter when its statblock is updated", () => {
    const combatant = addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(),
      Player: "player"
    });
    const combatantsSpy = jest.fn();
    encounter.Combatants.subscribe(combatantsSpy);

    combatant.StatBlock({
      ...StatBlock.Default(),
      HP: { Value: 15, Notes: "" }
    });
    expect(combatantsSpy).toHaveBeenCalledWith(encounter.Combatants());
  });

  describe("ToPlayerViewCombatantState", () => {
    test("Should show full HP for player characters", () => {
      const combatant = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        Player: "player"
      });
      const playerViewCombatantState = ToPlayerViewCombatantState(combatant);
      expect(playerViewCombatantState.HPDisplay).toEqual("1/1");
    });

    test("Should show qualitative HP for creatures", () => {
      const combatant = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default()
      });
      const playerViewCombatantState = ToPlayerViewCombatantState(combatant);
      expect(playerViewCombatantState.HPDisplay).toEqual(
        "<span class='healthyHP'>Healthy</span>"
      );
    });
  });
});
