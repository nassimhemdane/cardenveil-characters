import { PersistentCharacter } from "../../common/PersistentCharacter";
import { buildEncounter } from "../test/buildEncounter";

import { StatBlock } from "../../common/StatBlock";
import { Tag } from "../Combatant/Tag";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { addCombatantFromStatBlock } from "../test/addCombatant";
import { GetTimerReadout } from "../Widgets/GetTimerReadout";
import { Encounter } from "./Encounter";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";

describe("Encounter", () => {
  let encounter: Encounter;
  beforeEach(() => {
    InitializeTestSettings();
    encounter = buildEncounter();
  });

  test("A new Encounter has no combatants", () => {
    expect(encounter.Combatants().length).toBe(0);
  });

  test("round changes publish the combatant list to UI subscribers", () => {
    addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(),
      Cardenveil: DefaultCardenveilCreature()
    });
    const listener = jest.fn();
    encounter.Combatants.subscribe(listener);
    encounter.EncounterFlow.NextCardenveilPhase();
    encounter.EncounterFlow.NextCardenveilPhase();
    expect(listener).toHaveBeenCalled();
    expect(listener.mock.calls.every(([value]) => Array.isArray(value))).toBe(
      true
    );
    expect(listener).toHaveBeenLastCalledWith(encounter.Combatants());
  });

  test("Adding a statblock results in a combatant", () => {
    const statBlock = StatBlock.Default();
    encounter.AddCombatantFromStatBlock(statBlock);
    expect(encounter.Combatants().length).toBe(1);
    expect(encounter.Combatants()[0].StatBlock()).toEqual(statBlock);
  });

  test("undo et redo restaurent les opérations importantes de la rencontre", () => {
    encounter.StartEncounterAutosaves();
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "Gardien"
    });
    const id = encounter.Combatants()[0].Id;
    encounter.Combatants()[0].CurrentHP(7);

    expect(encounter.Undo()).toBe(true);
    expect(encounter.Combatants()).toHaveLength(0);
    expect(encounter.CanRedo()).toBe(true);

    expect(encounter.Redo()).toBe(true);
    expect(encounter.Combatants()).toHaveLength(1);
    expect(encounter.Combatants()[0].Id).toBe(id);
    expect(encounter.Combatants()[0].CurrentHP()).toBe(7);
  });

  test("Combat should not be active", () => {
    expect(encounter.EncounterFlow.State()).toBe("inactive");
  });

  test("NextTurn changes the active combatant and will return to the top of the initiative order", async () => {
    const combatant1 = addCombatantFromStatBlock(encounter);
    const combatant2 = addCombatantFromStatBlock(encounter);
    combatant1.Initiative(10);
    combatant2.Initiative(5);
    encounter.EncounterFlow.StartEncounter();

    const promptReroll = jest.fn();
    expect(encounter.EncounterFlow.ActiveCombatant()).toBe(
      encounter.Combatants()[0]
    );
    await encounter.EncounterFlow.NextTurn(promptReroll);
    expect(encounter.EncounterFlow.ActiveCombatant()).toBe(
      encounter.Combatants()[1]
    );
    await encounter.EncounterFlow.NextTurn(promptReroll);
    expect(encounter.EncounterFlow.ActiveCombatant()).toBe(
      encounter.Combatants()[0]
    );
    expect(promptReroll).toHaveBeenCalledTimes(1);
  });

  test("Display post-combat stats produces reasonable results", async () => {
    jest.useFakeTimers();

    for (let i = 0; i < 2; i++) {
      const thisCombatant = addCombatantFromStatBlock(encounter);
      thisCombatant.Initiative(2 - i);
      thisCombatant.Alias(`Combatant ${i}`);
    }

    encounter.EncounterFlow.StartEncounter();

    for (let i = 0; i < 5; i++) {
      jest.advanceTimersByTime(60 * 1000);
      await encounter.EncounterFlow.NextTurn(jest.fn());
    }

    expect(
      GetTimerReadout(encounter.EncounterFlow.CombatTimer.ElapsedSeconds())
    ).toBe("5:00");

    const combatant0Elapsed = encounter
        .Combatants()[0]
        .CombatTimer.ElapsedSeconds(),
      combatant0Rounds = encounter.Combatants()[0].CombatTimer.ElapsedRounds();

    expect(GetTimerReadout(combatant0Elapsed / combatant0Rounds)).toBe("1:00");

    const combatant1Elapsed = encounter
        .Combatants()[1]
        .CombatTimer.ElapsedSeconds(),
      combatant1Rounds = encounter.Combatants()[1].CombatTimer.ElapsedRounds();

    expect(GetTimerReadout(combatant1Elapsed / combatant1Rounds)).toBe("0:40");
  });

  test("Should properly populate beancounters for monsters", () => {
    const combatant = addCombatantFromStatBlock(encounter, {
      ...StatBlock.Default(),
      Traits: [
        {
          Name: "Spellcasting",
          Content:
            "• 1st level (4 slots): spell1, spell2\n• 2nd level (3 slots): spell3, spell4"
        },
        {
          Name: "Innate Spellcasting",
          Content: "3/day each: spell1, spell2\n1/day each: spell4, spell5"
        }
      ],
      Actions: [
        {
          Name: "Thrice Daily Action (3/Day)",
          Content: ""
        },
        {
          Name: "Recharge Action (Recharge 5-6)",
          Content: ""
        }
      ],
      LegendaryActions: [
        {
          Name: "",
          Content: ""
        }
      ],
      Player: ""
    });

    expect(combatant.CurrentNotes()).toBe(
      "Spellcasting Slots\n\n1st Level [4/4]\n\n2nd Level [3/3]\n\n" +
        "Innate Spellcasting Slots\n\n[3/3]\n\n[1/1]\n\n" +
        "Legendary Actions [3/3]\n\n" +
        "Thrice Daily Action [3/3]\n\n" +
        "Recharge Action [1/1]"
    );
  });

  describe("Initiative Ordering", () => {
    test("By roll", () => {
      const slow = addCombatantFromStatBlock(encounter);
      const fast = addCombatantFromStatBlock(encounter);
      expect(encounter.Combatants()).toEqual([slow, fast]);

      fast.Initiative(20);
      slow.Initiative(1);
      encounter.EncounterFlow.StartEncounter();
      expect(encounter.Combatants()).toEqual([fast, slow]);
    });

    test("By modifier", () => {
      const slow = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        InitiativeModifier: 0
      });
      const fast = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        InitiativeModifier: 2
      });
      encounter.EncounterFlow.StartEncounter();
      expect(encounter.Combatants()).toEqual([fast, slow]);
    });

    test("By group modifier", () => {
      const slow = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        InitiativeModifier: 0
      });
      const fast = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        InitiativeModifier: 2
      });
      const loner = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        InitiativeModifier: 1
      });
      slow.InitiativeGroup("group");
      fast.InitiativeGroup("group");
      encounter.EncounterFlow.StartEncounter();

      expect(encounter.Combatants()).toEqual([fast, slow, loner]);
    });

    test("Favor player characters", () => {
      const creature = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default()
      });
      const playerCharacter = addCombatantFromStatBlock(encounter, {
        ...StatBlock.Default(),
        Player: "player"
      });
      encounter.EncounterFlow.StartEncounter();
      expect(encounter.Combatants()).toEqual([playerCharacter, creature]);
    });
  });

  test("ActiveCombatantOnTop shows player view combatants in shifted order", () => {
    InitializeTestSettings({
      PlayerView: {
        ActiveCombatantOnTop: true
      }
    });

    for (let i = 0; i < 5; i++) {
      const thisCombatant = addCombatantFromStatBlock(encounter);
      thisCombatant.Initiative(i);
    }

    encounter.EncounterFlow.StartEncounter();
    expect(encounter.GetPlayerView().Combatants[0].Id).toBe(
      encounter.EncounterFlow.ActiveCombatant().Id
    );

    for (let i = 0; i < 5; i++) {
      encounter.EncounterFlow.NextTurn(jest.fn());
      expect(encounter.GetPlayerView().Combatants[0].Id).toBe(
        encounter.EncounterFlow.ActiveCombatant().Id
      );
    }
  });

  test("Encounter turn timer stops when encounter ends", () => {
    jest.useFakeTimers();
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" },
      Player: "player"
    });
    encounter.EncounterFlow.StartEncounter();
    jest.advanceTimersByTime(10000); // 10 seconds
    encounter.EncounterFlow.EndEncounter();
    expect(encounter.EncounterFlow.TurnTimerReadout()).toBe("0:00");
  });

  test("FlushCombatants removes all pending combatants", () => {
    const combatant1 = addCombatantFromStatBlock(encounter);
    const combatant2 = addCombatantFromStatBlock(encounter);
    const combatant3 = addCombatantFromStatBlock(encounter);

    encounter.RemoveCombatant(combatant1);
    encounter.RemoveCombatant(combatant2);

    encounter.FlushCombatants();

    expect(encounter.Combatants()).toEqual([combatant3]);
  });
});

describe("Tags", () => {
  beforeEach(() => {
    InitializeTestSettings();
  });

  test("Should appear in Player View", () => {
    const encounter = buildEncounter();
    const combatant = addCombatantFromStatBlock(encounter);
    combatant.Tags.push(new Tag("Some Tag", combatant, false));
    const playerView = encounter.GetPlayerView();
    const playerViewCombatant = playerView.Combatants[0];
    expect(playerViewCombatant.Tags).toEqual([
      {
        Text: "Some Tag",
        DurationRemaining: -1,
        DurationTiming: "StartOfTurn",
        DurationCombatantId: ""
      }
    ]);
  });

  test("Should not appear in Player View when hidden", () => {
    const encounter = buildEncounter();
    const combatant = addCombatantFromStatBlock(encounter);
    combatant.Tags.push(new Tag("Some Tag", combatant, true));
    const playerView = encounter.GetPlayerView();
    const playerViewCombatant = playerView.Combatants[0];
    expect(playerViewCombatant.Tags).toEqual([]);
  });
});

describe("LoadEncounterState", () => {
  test("refreshes a persistent PJ sheet without resetting encounter expenses", async () => {
    InitializeTestSettings();
    const base = buildEncounter(),
      creature = DefaultCardenveilCreature();
    creature.playerCharacter = true;
    creature.identity.gmNotes="Note privée de cette rencontre";
    creature.actionEconomy.action = 0;
    creature.combat.legendaryBreaks = { current: 0, maximum: 2 };
    creature.combat.resources = { mana: { current: 0, maximum: 4 } };
    base.AddCombatantFromPersistentCharacter(
      {
        ...PersistentCharacter.Initialize({
          ...StatBlock.Default(),
          Cardenveil: creature
        }),
        Id: "pj"
      },
      () => {}
    );
    const saved = base.ObservableEncounterState();
    const reference = JSON.parse(JSON.stringify(creature));
    reference.identity.gmNotes="Note permanente";
    reference.actionEconomy.action = 1;
    reference.combat.resources.mana.current = 4;
    reference.combat.legendaryBreaks.current = 2;
    reference.stats.force.score = 16;
    reference.sourceCharacter = { inventoryItems: [{ name: "Objet reçu" }] };
    const encounter = buildEncounter();
    encounter.LoadEncounterState(saved, () => {}, {
      GetOrCreateListingById: async () => ({
        GetWithTemplate: async fallback => {
          Object.assign(fallback.StatBlock.Cardenveil,reference);
          return {StatBlock:{...StatBlock.Default(),Cardenveil:reference},CurrentHP:10,Notes:''};
        }
      })
    } as any);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    const restored = encounter.Combatants()[0].StatBlock().Cardenveil;
    expect(restored.identity.gmNotes).toBe("Note privée de cette rencontre");
    expect(restored.actionEconomy.action).toBe(0);
    expect(restored.combat.resources.mana.current).toBe(0);
    expect(restored.combat.legendaryBreaks.current).toBe(0);
    expect(restored.stats.force.score).toBe(16);
    expect(restored.sourceCharacter.inventoryItems).toEqual([
      { name: "Objet reçu" }
    ]);
    expect(reference.actionEconomy.action).toBe(1);
    base.ClearEncounter();
    encounter.ClearEncounter();
  });
  test("Should load combatants in order", () => {
    const baseEncounter = buildEncounter();

    for (const initiative of [10, 5, 15]) {
      const combatant = addCombatantFromStatBlock(baseEncounter, {
        ...StatBlock.Default(),
        Name: "Initiative " + initiative
      });
      combatant.Initiative(initiative);
    }

    baseEncounter.EncounterFlow.StartEncounter();

    expect(baseEncounter.Combatants().map(c => c.Initiative())).toEqual([
      15, 10, 5
    ]);
    expect(baseEncounter.EncounterFlow.State()).toEqual("active");

    const encounterState = baseEncounter.ObservableEncounterState();
    const encounter = buildEncounter();
    encounter.LoadEncounterState(encounterState, () => {}, null);

    expect(encounter.Combatants().map(c => c.Initiative())).toEqual([
      15, 10, 5
    ]);
    expect(encounter.EncounterFlow.State()).toEqual("active");
  });
});
