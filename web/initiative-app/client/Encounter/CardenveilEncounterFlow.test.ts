import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { StatBlock } from "../../common/StatBlock";
import { buildEncounter } from "../test/buildEncounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";

describe("déroulement Cardenveil", () => {
  beforeEach(() => InitializeTestSettings());

  test("conserve les dépenses avant le tour et recharge tous les compteurs à la fin du round", async () => {
    const encounter = buildEncounter();
    const first = DefaultCardenveilCreature();
    const second = DefaultCardenveilCreature();
    second.combat.speed = 9;
    second.actionEconomy.maximum = {
      action: 2,
      bonusAction: 1,
      reaction: 1,
      movementUses: 2
    };
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "Premier",
      Cardenveil: first
    });
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "Second",
      Cardenveil: second
    });
    const [a, b] = encounter.Combatants();
    a.Initiative(20);
    b.Initiative(1);
    const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
    encounter.EncounterFlow.StartEncounter();
    random.mockRestore();
    const spendAll = (combatant: typeof a) => {
      const block = combatant.StatBlock();
      const creature = block.Cardenveil!;
      combatant.StatBlock({
        ...block,
        Cardenveil: {
          ...creature,
          actionEconomy: {
            ...creature.actionEconomy,
            action: 0,
            bonusAction: 0,
            reaction: 0,
            movementRemaining: 0,
            movementUses: 0
          }
        }
      });
    };
    try {
      spendAll(a);
      spendAll(b);
      await encounter.EncounterFlow.NextTurn(jest.fn());
      expect(encounter.EncounterFlow.ActiveCombatant()).toBe(b);
      expect(b.StatBlock().Cardenveil!.actionEconomy.reaction).toBe(0);
      expect(b.StatBlock().Cardenveil!.actionEconomy.action).toBe(0);
      expect(b.StatBlock().Cardenveil!.actionEconomy.movementUses).toBe(0);
      await encounter.EncounterFlow.NextTurn(jest.fn());
      expect(encounter.EncounterFlow.CardenveilPhase()).toBe("players");
      expect(a.StatBlock().Cardenveil!.actionEconomy.action).toBe(0);
      encounter.EncounterFlow.NextCardenveilPhase();
      expect(a.StatBlock().Cardenveil!.actionEconomy.action).toBe(1);
      expect(b.StatBlock().Cardenveil!.actionEconomy).toEqual({
        action: 2,
        bonusAction: 1,
        reaction: 1,
        movementUses: 2,
        movementRemaining: 9,
        maximum: second.actionEconomy.maximum
      });
    } finally {
      encounter.EncounterFlow.EndEncounter();
    }
  });

  test("phase MJ puis joueurs, avec intervention libre d'un PJ sans recharge", async () => {
    const encounter = buildEncounter();
    const playerCreature = DefaultCardenveilCreature();
    playerCreature.playerCharacter = true;
    const npcCreature = DefaultCardenveilCreature();
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "PJ",
      Player: "player",
      Cardenveil: playerCreature
    });
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "PNJ",
      Cardenveil: npcCreature
    });
    const player = encounter
      .Combatants()
      .find(c => c.StatBlock().Name === "PJ")!;
    const npc = encounter.Combatants().find(c => c.StatBlock().Name === "PNJ")!;
    player.Initiative(-50);
    npc.Initiative(42);

    encounter.EncounterFlow.StartEncounter();
    expect(encounter.Combatants().map(c => c.StatBlock().Name)).toEqual([
      "PNJ",
      "PJ"
    ]);
    expect(encounter.EncounterFlow.ActiveCombatant()).toBe(npc);
    const block = player.StatBlock();
    player.StatBlock({
      ...block,
      Cardenveil: {
        ...block.Cardenveil,
        actionEconomy: { ...block.Cardenveil.actionEconomy, reaction: 0 }
      }
    });
    expect(encounter.EncounterFlow.ActivateCardenveilCombatant(player)).toBe(
      true
    );
    expect(encounter.EncounterFlow.CardenveilPhase()).toBe("gm");
    expect(player.StatBlock().Cardenveil.effectiveTurn).toBe(0);
    await encounter.EncounterFlow.NextTurn(jest.fn());
    expect(encounter.EncounterFlow.CardenveilPhase()).toBe("players");
    expect(encounter.EncounterFlow.ActiveCombatant()).toBe(player);
    expect(player.StatBlock().Cardenveil.actionEconomy.reaction).toBe(0);
    encounter.EncounterFlow.NextCardenveilPhase();
    expect(encounter.EncounterFlow.CombatTimer.ElapsedRounds()).toBe(2);
    expect(player.StatBlock().Cardenveil.actionEconomy.reaction).toBe(1);
    encounter.EncounterFlow.EndEncounter();
  });

  test("expire les effets au début du tour effectif", () => {
    const encounter = buildEncounter();
    const creature = DefaultCardenveilCreature();
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "PNJ",
      Cardenveil: creature
    });
    const combatant = encounter.Combatants()[0];
    const block = combatant.StatBlock();
    block.Cardenveil!.effects = [
      {
        id: "effet-1",
        targetId: combatant.Id,
        name: "Étourdi",
        category: "condition",
        duration: 1,
        expiration: "target-turn",
        visibleToPlayers: true
      }
    ];
    combatant.StatBlock({ ...block });
    encounter.EncounterFlow.StartEncounter();
    expect(combatant.StatBlock().Cardenveil?.effects).toEqual([]);
    expect(combatant.StatBlock().Cardenveil?.effectiveTurn).toBe(1);
    encounter.EncounterFlow.EndEncounter();
  });

  test("recharge les capacités au début du tour et du round", async () => {
    const encounter = buildEncounter();
    const creature = DefaultCardenveilCreature();
    creature.abilities = [
      {
        id: "tour",
        name: "Tour",
        description: "",
        actionType: "action",
        tier: 1,
        target: "unique",
        limitedUses: { current: 0, maximum: 1, recharge: "turn" }
      },
      {
        id: "round",
        name: "Round",
        description: "",
        actionType: "action",
        tier: 1,
        target: "unique",
        limitedUses: { current: 0, maximum: 2, recharge: "round" }
      }
    ];
    encounter.AddCombatantFromStatBlock({
      ...StatBlock.Default(),
      Name: "PNJ",
      Cardenveil: creature
    });
    encounter.EncounterFlow.StartEncounter();
    expect(
      encounter.Combatants()[0].StatBlock().Cardenveil!.abilities[0].limitedUses
        ?.current
    ).toBe(1);
    await encounter.EncounterFlow.NextTurn(jest.fn());
    encounter.EncounterFlow.NextCardenveilPhase();
    expect(
      encounter.Combatants()[0].StatBlock().Cardenveil!.abilities[1].limitedUses
        ?.current
    ).toBe(2);
    encounter.EncounterFlow.EndEncounter();
  });
});
