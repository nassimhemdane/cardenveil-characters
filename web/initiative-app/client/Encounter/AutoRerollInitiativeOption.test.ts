import { AutoRerollInitiativeOption } from "../../common/Settings";
import { StatBlock } from "../../common/StatBlock";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { addCombatantFromStatBlock } from "../test/addCombatant";
import { buildEncounter } from "../test/buildEncounter";

describe("AutoRerollInitiativeOption", () => {
  beforeEach(() => {
    InitializeTestSettings();
  });

  const runEncounter = promptReroll => {
    const encounter = buildEncounter();
    const combatant1 = addCombatantFromStatBlock(encounter);
    const combatant2 = addCombatantFromStatBlock(encounter);
    combatant1.Initiative(10);
    combatant2.Initiative(5);
    encounter.EncounterFlow.StartEncounter();
    encounter.EncounterFlow.NextTurn(promptReroll);
    encounter.EncounterFlow.NextTurn(promptReroll);
    return encounter;
  };

  test("Default prompts at each new round", () => {
    const promptReroll = jest.fn();
    runEncounter(promptReroll);
    expect(promptReroll).toBeCalledTimes(1);
  });

  test("No", () => {
    InitializeTestSettings({
      Rules: { AutoRerollInitiative: AutoRerollInitiativeOption.No }
    });
    const promptReroll = jest.fn();
    runEncounter(promptReroll);
    expect(promptReroll).not.toBeCalled();
  });

  test("Prompt", () => {
    InitializeTestSettings({
      Rules: {
        AutoRerollInitiative: AutoRerollInitiativeOption.Prompt
      }
    });
    const promptReroll = jest.fn();
    runEncounter(promptReroll);
    expect(promptReroll).toBeCalled();
  });

  test("Automatic", () => {
    InitializeTestSettings({
      Rules: {
        AutoRerollInitiative: AutoRerollInitiativeOption.Automatic
      }
    });
    const promptReroll = jest.fn();
    Math.random = () => 0.999999;
    const encounter = runEncounter(promptReroll);
    expect(encounter.Combatants()[0].Initiative()).toEqual(20);
    expect(encounter.Combatants()[1].Initiative()).toEqual(20);
  });
});
