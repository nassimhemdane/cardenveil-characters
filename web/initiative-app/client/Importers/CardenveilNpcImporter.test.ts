import { mergeNpcDefaults, normalizeNpc } from "../../common/CardenveilNpc";
import { NpcToStatBlock } from "./CardenveilNpcImporter";
import { buildEncounter } from "../test/buildEncounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { ToPlayerViewCombatantState } from "../Combatant/ToPlayerViewCombatantState";
import {
  UpdateLegacyEncounterState,
  UpdateLegacySavedEncounter
} from "../Encounter/UpdateLegacySavedEncounter";
import { resolveGroupSavingThrow } from "../CardenveilRules/GroupSavingThrow";

describe("PNJ natifs permissifs", () => {
  test("main et phase sauvegardées sans fuite dans la vue joueur", () => {
    InitializeTestSettings();
    const encounter = buildEncounter();
    encounter.AddCombatantFromStatBlock(
      NpcToStatBlock({ identity: { tier: 3 } })
    );
    encounter.NpcGmHand({
      deck: [],
      hand: [{ id: "private", color: "red", value: 9 }],
      discard: [],
      lastDrawRound: 3
    });
    encounter.NpcPlayerCount(4);
    encounter.EncounterFlow.CardenveilPhase("players");
    encounter.EncounterFlow.CombatTimer.SetElapsedRounds(3);
    encounter.EncounterFlow.State("active");
    const state = encounter.FullEncounterState();
    expect(JSON.stringify(encounter.GetPlayerView())).not.toContain("private");
    const restored = buildEncounter();
    restored.LoadEncounterState(
      UpdateLegacyEncounterState(state),
      jest.fn(),
      null
    );
    expect(restored.NpcGmHand()).toEqual(encounter.NpcGmHand());
    expect(restored.NpcPlayerCount()).toBe(4);
    expect(restored.EncounterFlow.CardenveilPhase()).toBe("players");
    expect(restored.EncounterFlow.State()).toBe("active");
    expect(restored.EncounterFlow.CombatTimer.ElapsedRounds()).toBe(3);
    expect(UpdateLegacySavedEncounter(state).NpcGmHand).toEqual(
      encounter.NpcGmHand()
    );
    restored.NpcGmHand().hand.pop();
    expect(encounter.NpcGmHand().hand).toHaveLength(1);
    encounter.ClearEncounter();
    restored.ClearEncounter();
  });

  test("sauvegarde collective des Sbires et individuelle pour les autres PNJ", () => {
    const swarm = NpcToStatBlock({
      id: "swarm",
      identity: { tier: 1 }
    }).Cardenveil;
    const other = NpcToStatBlock({ identity: { tier: 2 } }).Cardenveil;
    const random = jest.fn().mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const results = resolveGroupSavingThrow(
      [
        { id: "a", name: "a", creature: swarm },
        { id: "b", name: "b", creature: swarm },
        { id: "c", name: "c", creature: other }
      ],
      "athletisme",
      10,
      undefined,
      random
    );
    expect(random).toHaveBeenCalledTimes(2);
    expect(results.map(result => result.die)).toEqual([1, 1, 20]);
  });
  test("complète un soldat partiel sans inventer niveau ou budget", () => {
    const source = {
      identity: { nom: "Soldat de cire", tier: 2 },
      derived: { pvMax: 30 },
      capacities: [{ description: "Inflige 3d6 dégâts." }]
    };
    const snapshot = JSON.stringify(source);
    const { definition: npc } = normalizeNpc(source);
    expect(npc.resources).toEqual({
      actions: 1,
      bonusActions: 0,
      reactions: 1
    });
    expect(npc.derived).toMatchObject({
      pvMax: 30,
      mouvement: 10,
      initiative: 0,
      seuilMiss: 1,
      seuilPerception: 10
    });
    expect(npc.identity.niveau).toBeNull();
    expect(npc.abstract.budgetVitalite).toBeNull();
    expect(npc.capacities[0].cost).toBeUndefined();
    expect(npc.capacities[0].damage).toBeUndefined();
    expect(JSON.stringify(source)).toBe(snapshot);
  });

  test("préserve les valeurs falsy, tableaux vides et extensions imbriquées", () => {
    const npc = normalizeNpc({
      stats: { agilite: 0 },
      derived: { pvMax: 0, initiative: 0 },
      equipment: { armes: [] },
      weapons: [{ id: "hache" }],
      narrative: { flag: false, text: "", data: [1] },
      extension: { x: 0 }
    }).definition;
    expect(npc.stats.agilite).toBe(0);
    expect(npc.derived).toMatchObject({
      pvMax: 0,
      initiative: 0,
      seuilMiss: 6
    });
    expect(npc.equipment.armes).toEqual([]);
    expect(npc.narrative).toEqual({ flag: false, text: "", data: [1] });
    expect(npc.extension).toEqual({ x: 0 });
    expect(
      mergeNpcDefaults({ a: [1, 2], b: { c: 1, d: 2 } }, { a: [], b: { c: 0 } })
    ).toEqual({ a: [], b: { c: 0, d: 2 } });
  });

  test("les défauts neutres ne masquent pas les dérivations et null reste inconnu sans règle", () => {
    const npc = normalizeNpc({
      stats: { agilite: 8, esprit: 14 },
      derived: { seuilMiss: null }
    }).definition;
    expect(npc.derived).toMatchObject({
      seuilMiss: 2,
      initiative: -2,
      mouvement: 9,
      seuilPerception: 12,
      pvMax: null
    });
    expect(npc.resources.actions).toBeNull();
    expect(npc.abstract.budgetOffensif.global).toBeNull();
  });

  test.each([1, 2, 3, 4, 5, 6])(
    "résout le tier %i sans choisir une pioche arbitraire",
    tier => {
      const { definition: npc, warnings } = normalizeNpc({
        identity: { tier }
      });
      expect(npc.passives.pioche).toBe(0);
      expect(npc.resources.actions).toBe(tier < 4 ? 1 : null);
      expect(warnings.some(warning => warning.path === "passives.pioche")).toBe(
        tier >= 3 && tier <= 5
      );
    }
  );

  test("avertit sans écraser et déduit les coûts seulement quand le code existe", () => {
    const { definition: npc, warnings } = normalizeNpc({
      identity: { tier: 1 },
      stats: { force: 14 },
      capacities: [
        { code: "R1" },
        { code: "N2", cost: { total: 0 } },
        { description: "Libre" }
      ]
    });
    expect(npc.stats.force).toBe(14);
    expect(npc.capacities[0].cost).toEqual({ color: "red", total: 2 });
    expect(npc.capacities[1].cost).toEqual({ color: "black", total: 0 });
    expect(npc.capacities[2].usage).toBeUndefined();
    expect(warnings.some(warning => warning.path === "stats.force")).toBe(true);
    expect(warnings.some(warning => warning.path === "capacities.0.code")).toBe(
      true
    );
  });

  test("calcule le budget offensif seulement si tous ses termes sont connus", () => {
    const npc = normalizeNpc({
      resources: { actions: 2, bonusActions: 1, reactions: 1 },
      abstract: { budgetOffensif: { action: 10, bonusAction: 4, reaction: 6 } }
    }).definition;
    expect(npc.abstract.budgetOffensif.global).toBe(27);
  });

  test("deux instances indépendantes et PV inconnus préservés dans la vue joueur", () => {
    InitializeTestSettings();
    const encounter = buildEncounter();
    const block = NpcToStatBlock({ identity: { nom: "Incomplet", tier: 3 } });
    encounter.AddCombatantFromStatBlock(block);
    encounter.AddCombatantFromStatBlock(block);
    const [a, b] = encounter.Combatants();
    a.StatBlock().Cardenveil.actionEconomy.action = 0;
    a.StatBlock().Cardenveil.activeNpcPhases.push("phase");
    expect(b.StatBlock().Cardenveil.actionEconomy.action).toBe(1);
    expect(block.Cardenveil.actionEconomy.action).toBe(1);
    expect(b.StatBlock().Cardenveil.activeNpcPhases).toEqual([]);
    expect(a.CurrentHP()).toBeNull();
    expect(ToPlayerViewCombatantState(a).HealthState).toBeUndefined();
    encounter.ClearEncounter();
  });
});
