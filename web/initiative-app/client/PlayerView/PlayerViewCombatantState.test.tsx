import { HpVerbosityOption } from "../../common/PlayerViewSettings";
import { StatBlock } from "../../common/StatBlock";
import { Encounter } from "../Encounter/Encounter";
import { CurrentSettings } from "../Settings/Settings";
import { buildEncounter } from "../test/buildEncounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";

describe("PlayerViewCombatantState", () => {
  let encounter: Encounter;

  beforeEach(() => {
    InitializeTestSettings();
    encounter = buildEncounter();
  });

  test("Player HP is displayed", () => {
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" },
      Player: "player"
    });
    encounter.EncounterFlow.StartEncounter();
    const playerViewState = encounter.GetPlayerView();
    expect(playerViewState.Combatants[0].HPDisplay).toBe("10/10");
    expect(playerViewState.Combatants[0].HealthState).toBe("healthy");
  });

  test("Creature HP is obfuscated", () => {
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" }
    });
    encounter.EncounterFlow.StartEncounter();
    const playerViewState = encounter.GetPlayerView();
    expect(playerViewState.Combatants[0].HPDisplay).toBe(
      "<span class='healthyHP'>Healthy</span>"
    );
    expect(playerViewState.Combatants[0].HealthState).toBe("healthy");
  });

  test("Creature HP setting actual HP", () => {
    const settings = CurrentSettings();
    settings.PlayerView.MonsterHPVerbosity = HpVerbosityOption.ActualHP;
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" }
    });
    encounter.EncounterFlow.StartEncounter();
    const playerViewState = encounter.GetPlayerView();
    expect(playerViewState.Combatants[0].HPDisplay).toBe("10/10");
    expect(playerViewState.Combatants[0].HealthState).toBe("healthy");
  });

  test("Player HP setting obfuscated HP", () => {
    const settings = CurrentSettings();
    settings.PlayerView.PlayerHPVerbosity = HpVerbosityOption.ColoredLabel;
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      HP: { Value: 10, Notes: "" }
    });
    encounter.EncounterFlow.StartEncounter();
    const playerViewState = encounter.GetPlayerView();
    expect(playerViewState.Combatants[0].HPDisplay).toBe(
      "<span class='healthyHP'>Healthy</span>"
    );
  });

  test.each([HpVerbosityOption.HideAll, HpVerbosityOption.DamageTaken])(
    "Creature health state is omitted when HP is displayed as %s",
    hpVerbosity => {
      const settings = CurrentSettings();
      settings.PlayerView.MonsterHPVerbosity = hpVerbosity;
      encounter.AddCombatantFromStatBlock({
        ...StatBlock.Default(),
        HP: { Value: 10, Notes: "" }
      });
      encounter.EncounterFlow.StartEncounter();

      expect(
        encounter.GetPlayerView().Combatants[0].HealthState
      ).toBeUndefined();
    }
  );

  test("filtre chaque information Cardenveil selon les choix du MJ", () => {
    const creature = DefaultCardenveilCreature();
    creature.identity.name = "Boss secret";
    creature.playerViewVisibility = { name: false, hp: false, stats: true, abilities: true, effects: true };
    creature.abilities = [{ id: "a1", name: "Frappe", description: "Visible", actionType: "action", tier: 1, target: "unique" }];
    creature.effects = [
      { id: "visible", name: "Gelé", category: "condition", duration: 1, expiration: "target-turn", visibleToPlayers: true },
      { id: "secret", name: "Malédiction secrète", category: "condition", duration: null, expiration: "manual", visibleToPlayers: false }
    ];
    encounter.AddCombatantFromStatBlock({ ...StatBlock.Default(), Name: "Boss secret", Cardenveil: creature });

    const state = encounter.GetPlayerView().Combatants[0];
    expect(state.Name).toBe("Créature inconnue");
    expect(state.HPDisplay).toBe("");
    expect(state.HealthState).toBeUndefined();
    expect(state.CardenveilDetails?.stats?.force.score).toBe(10);
    expect(state.CardenveilDetails?.abilities?.map(ability => ability.name)).toEqual(["Frappe"]);
    expect(state.CardenveilDetails?.effects?.map(effect => effect.name)).toEqual(["Gelé"]);
    expect(JSON.stringify(state)).not.toContain("Malédiction secrète");
  });
});
