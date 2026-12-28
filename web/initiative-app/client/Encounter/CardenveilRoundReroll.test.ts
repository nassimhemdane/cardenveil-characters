import { AutoRerollInitiativeOption } from "../../common/Settings";
import { StatBlock } from "../../common/StatBlock";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { EncounterCommander } from "../Commands/EncounterCommander";
import { PromptQueue } from "../Commands/PromptQueue";
import { UpdateSettings } from "../Settings/Settings";
import { getDefaultSettings } from "../../common/Settings";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { buildEncounter } from "../test/buildEncounter";

const start = () => {
  const encounter = buildEncounter();
  const player = DefaultCardenveilCreature();
  player.playerCharacter = true;
  encounter.AddCombatantFromStatBlock({
    ...StatBlock.Default(), Name: "PJ", Player: "player", Cardenveil: player
  });
  ["a", "b"].forEach(id =>
    encounter.AddCombatantFromStatBlock(
      NpcToStatBlock({ id, identity: { nom: id, tier: 3 }, resources: { actions: 1 } })
    )
  );
  const find = (name: string) =>
    encounter.Combatants().find(c => c.StatBlock().Name === name)!;
  find("PJ").Initiative(-50);
  find("a").Initiative(20);
  find("b").Initiative(5);
  encounter.EncounterFlow.StartEncounter();
  const queue = new PromptQueue();
  const commander = new EncounterCommander({ Encounter: encounter, PromptQueue: queue } as any);
  return { encounter, flow: encounter.EncounterFlow, find, queue, prompt: commander.PromptRoundInitiative };
};

describe("relance d'initiative à chaque round Cardenveil", () => {
  beforeEach(() => InitializeTestSettings());

  test("le round attend la saisie, qui ne concerne que les PNJ et fixe le nouvel ordre", async () => {
    const { flow, find, queue, prompt } = start();
    await flow.NextTurn(prompt); // b
    await flow.NextTurn(prompt); // phase joueurs
    expect(flow.CardenveilPhase()).toBe("players");
    expect(queue.GetPrompts()).toHaveLength(0);

    const pending = flow.NextTurn(prompt);
    expect(queue.GetPrompts()).toHaveLength(1);
    expect(flow.CombatTimer.ElapsedRounds()).toBe(1);
    await flow.NextTurn(prompt); // double clic : ni second prompt, ni round sauté
    await flow.NextCardenveilPhase(prompt);
    expect(queue.GetPrompts()).toHaveLength(1);

    const model = queue.GetPrompts()[0][0];
    expect(Object.keys(model.initialValues.initiativesById).sort()).toEqual(
      [find("a").Id, find("b").Id].sort()
    );
    model.initialValues.initiativesById[find("a").Id].finalValue = 3;
    model.initialValues.initiativesById[find("b").Id].finalValue = 18;
    model.onSubmit(model.initialValues);
    await pending;
    expect(flow.CombatTimer.ElapsedRounds()).toBe(2);
    expect(flow.CardenveilPhase()).toBe("gm");
    expect(flow.ActiveCombatant()).toBe(find("b"));
    expect(find("PJ").Initiative()).toBe(-50);
    expect(find("b").StatBlock().Cardenveil.effectiveTurn).toBe(2);
    flow.EndEncounter();
  });

  test("fermer le prompt garde les initiatives et passe au round suivant", async () => {
    const { flow, find, queue, prompt } = start();
    await flow.NextCardenveilPhase(prompt);
    const pending = flow.NextCardenveilPhase(prompt);
    queue.GetPrompts()[0][0].onDismiss();
    await pending;
    expect(flow.CombatTimer.ElapsedRounds()).toBe(2);
    expect(find("a").Initiative()).toBe(20);
    expect(flow.AwaitingReroll()).toBe(false);
    flow.EndEncounter();
  });

  test("un combat terminé pendant la saisie n'avance pas", async () => {
    const { flow, queue, prompt } = start();
    await flow.NextCardenveilPhase(prompt);
    const pending = flow.NextCardenveilPhase(prompt);
    flow.EndEncounter();
    queue.GetPrompts()[0][0].onDismiss();
    await pending;
    expect(flow.State()).toBe("inactive");
    expect(flow.CombatTimer.ElapsedRounds()).toBe(1);
  });

  test("l'ancien « Non » enregistré passe une seule fois à la saisie", () => {
    const old: any = getDefaultSettings();
    old.Rules.AutoRerollInitiative = AutoRerollInitiativeOption.No;
    delete old.Cardenveil.RoundRerollDefaulted;
    const migrated = UpdateSettings(old);
    expect(migrated.Rules.AutoRerollInitiative).toBe(AutoRerollInitiativeOption.Prompt);
    migrated.Rules.AutoRerollInitiative = AutoRerollInitiativeOption.No;
    expect(UpdateSettings(migrated).Rules.AutoRerollInitiative).toBe(AutoRerollInitiativeOption.No);
  });
});
