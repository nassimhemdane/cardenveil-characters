import {
  importBestiaryRequests,
  parseBestiaryQuery
} from "./BestiaryQueryImport";
import { buildEncounter } from "../test/buildEncounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";

const gobelin = {
  templateId: "cardenveil-npc",
  schemaVersion: 1,
  id: "gobelin",
  identity: { nom: "Gobelin", tier: 1, niveau: 1, typeCreature: "Humanoïde" },
  stats: { force: 11, agilite: 16, esprit: 10, social: 9 },
  derived: { pvMax: 42, seuilMiss: 1 },
  defense: { armure: 4 },
  resources: { actions: 1, bonusActions: 1, reactions: 0 },
  weapons: [
    {
      id: "cimeterre",
      nom: "Cimeterre",
      de: "d6",
      caracteristique: "agilite",
      bonusDegats: 2,
      typeDegats: ["Tranchant"],
      proprietes: ["Finesse"]
    }
  ],
  capacities: [
    {
      id: "gobelin-cimeterre-1",
      name: "Cimeterre",
      usage: "Action",
      code: "AT",
      cost: { total: 0, color: null },
      description: "1 DB Tranchant.",
      damage: [{ mode: "DB", value: 1, weaponId: "cimeterre" }]
    },
    {
      id: "gobelin-evasion-1",
      name: "Évasion agile",
      usage: "Bonus Action",
      code: "N1",
      cost: { total: 2, color: "black" },
      description: "Se désengage."
    }
  ]
};

describe("import du bestiaire par paramètre d'URL", () => {
  test("lit des identifiants avec multiplicateur et ignore les parts invalides", () => {
    expect(parseBestiaryQuery("gobelin:2,troll, Dragon-Bleu-Adulte:1,<script>,x:99")).toEqual([
      { id: "gobelin", count: 2 },
      { id: "troll", count: 1 },
      { id: "dragon-bleu-adulte", count: 1 },
      { id: "x", count: 20 }
    ]);
    expect(parseBestiaryQuery(null)).toEqual([]);
    expect(parseBestiaryQuery("")).toEqual([]);
  });

  test("ajoute des instances indépendantes et signale les fiches absentes", async () => {
    InitializeTestSettings();
    const encounter = buildEncounter();
    const fetchNpc = jest.fn(async (id: string) => {
      if (id === "gobelin") return gobelin;
      throw new Error("404");
    });
    const result = await importBestiaryRequests(
      parseBestiaryQuery("gobelin:2,inconnu"),
      block => encounter.AddCombatantFromStatBlock(block),
      fetchNpc
    );
    expect(result).toEqual({ added: ["Gobelin ×2"], missing: ["inconnu"] });
    expect(fetchNpc).toHaveBeenCalledTimes(2);
    const [first, second] = encounter.Combatants();
    expect(first.StatBlock().Name).toBe("Gobelin");
    expect(first.CurrentHP()).toBe(42);
    expect(first.StatBlock().Cardenveil.npcDefinition.capacities[1].cost).toEqual({
      total: 2,
      color: "black"
    });
    first.StatBlock().Cardenveil.actionEconomy.action = 0;
    first.CurrentHP(10);
    expect(second.StatBlock().Cardenveil.actionEconomy.action).toBe(1);
    expect(second.CurrentHP()).toBe(42);
    expect(gobelin.capacities[1].cost.total).toBe(2);
    encounter.ClearEncounter();
  });
});
