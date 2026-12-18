import { StatBlock } from "../../common/StatBlock";
import { Encounter } from "../Encounter/Encounter";
import { DisplayedRoll } from "../Components/DiceDisplay";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { addCombatantFromStatBlock } from "../test/addCombatant";
import { TrackerViewModel } from "../TrackerViewModel";
import { CombatantCommander } from "./CombatantCommander";

describe("CombatantCommander", () => {
  let encounter: Encounter;
  let combatantCommander: CombatantCommander;
  let trackerViewModel: TrackerViewModel;
  beforeEach(() => {
    window.confirm = () => true;

    InitializeTestSettings();

    const mockIo: any = {
      on: jest.fn(),
      emit: jest.fn()
    };

    trackerViewModel = new TrackerViewModel(mockIo);
    encounter = trackerViewModel.Encounter;
    combatantCommander = trackerViewModel.CombatantCommander;
  });

  afterEach(() => {
    encounter.ClearEncounter();
  });

  test("Apply Damage", () => {
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10 }
    });
    const combatantViewModel = trackerViewModel.CombatantViewModels()[0];
    expect(combatantViewModel.HP()).toEqual("10/10");
    combatantViewModel.ApplyDamage("5");
    expect(combatantViewModel.HP()).toEqual("5/10");
  });

  test("Toggle Hidden", () => {
    encounter.AddCombatantFromStatBlock(StatBlock.Default());
    const combatantViewModel = trackerViewModel.CombatantViewModels()[0];

    const playerViewBeforeToggle = encounter.GetPlayerView();
    expect(playerViewBeforeToggle.Combatants).toHaveLength(1);

    combatantCommander.Select(combatantViewModel);
    combatantCommander.ToggleHidden();
    const playerView = encounter.GetPlayerView();

    expect(playerView.Combatants).toHaveLength(0);
  });

  test("Toggle Reveal AC", () => {
    encounter.AddCombatantFromStatBlock(StatBlock.Default());
    const combatantViewModel = trackerViewModel.CombatantViewModels()[0];

    const playerViewBeforeToggle = encounter.GetPlayerView();
    expect(playerViewBeforeToggle.Combatants[0].AC).toBeUndefined();

    combatantCommander.Select(combatantViewModel);
    combatantCommander.ToggleRevealedAC();
    const playerView = encounter.GetPlayerView();

    expect(playerView.Combatants[0].AC).toBe(10);
  });

  test("Should maintain selection when initiative order changes", () => {
    const combatant1 = addCombatantFromStatBlock(encounter);
    const combatant2 = addCombatantFromStatBlock(encounter);

    combatant1.Initiative(15);
    combatant2.Initiative(10);
    encounter.SortByInitiative(false);

    expect(trackerViewModel.CombatantViewModels()[0].Combatant).toBe(
      combatant1
    );

    const combatantViewModel = trackerViewModel.CombatantViewModels()[0];
    expect(combatantViewModel.Combatant).toBe(combatant1);

    combatantCommander.Select(combatantViewModel);
    combatantViewModel.ApplyInitiative(5);

    expect(trackerViewModel.CombatantViewModels()[1].Combatant).toBe(
      combatant1
    );

    expect(combatantCommander.SelectedCombatants()[0]).toBe(
      trackerViewModel.CombatantViewModels()[1]
    );
  });

  test("rerolls the original dice expression", () => {
    const random = jest
      .spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.2)
      .mockReturnValue(0.999999);

    const results: DisplayedRoll[] = [];
    const receive = (event: CustomEvent<DisplayedRoll>) => results.push(event.detail);
    window.addEventListener("cardenveil-roll-result", receive as EventListener);
    try {
      combatantCommander.RollDice("2d6 + 3");
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({formula: "2d6 + 3", rolls: [1, 2], total: 6});
      results[0].reroll();
      expect(results).toHaveLength(2);
      expect(results[1]).toMatchObject({formula: "2d6 + 3", rolls: [6, 6], total: 15});
      expect(trackerViewModel.PromptQueue.GetPrompts()).toHaveLength(0);
    } finally {
      window.removeEventListener("cardenveil-roll-result", receive as EventListener);
      random.mockRestore();
    }
  });
});
