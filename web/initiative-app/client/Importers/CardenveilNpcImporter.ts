import {
  cloneNative,
  NativeObject,
  normalizeNpc
} from "../../common/CardenveilNpc";
import {
  CardenveilCreature,
  DefaultCardenveilCreature
} from "../../common/CardenveilCreature";
import { StatBlock } from "../../common/StatBlock";

const list = (value: any): any[] => (Array.isArray(value) ? value : []);
const numeric = (value: any, fallback: number = null): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const skillId = (name: any) =>
  String(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s/g, "");

export function NpcToStatBlock(source: NativeObject): StatBlock {
  const { definition: npc, warnings } = normalizeNpc(source);
  const creature: CardenveilCreature = DefaultCardenveilCreature();
  creature.npcDefinition = cloneNative(npc);
  creature.npcWarnings = warnings;
  creature.playerCharacter = false;
  creature.identity = {
    name: String(npc.identity?.nom ?? ""),
    type: npc.identity?.typeCreature,
    size: npc.identity?.taille,
    portrait: npc.portrait,
    description: npc.notes,
    gmNotes: npc.notes,
    combatPhilosophy: npc.directive?.description,
    category: npc.identity?.tier >= 5 ? "boss" : "standard",
    powerLevel: npc.identity?.niveau,
    tags: [
      "PNJ",
      npc.identity?.tier ? `T${npc.identity.tier}` : "Tier non renseigné",
      ...(npc.identity?.rangLabel ? [String(npc.identity.rangLabel)] : [])
    ]
  };
  ["force", "agilite", "esprit", "social"].forEach(
    key => (creature.stats[key] = { score: numeric(npc.stats?.[key], 10) })
  );
  list(npc.skills?.maitrisees).forEach(name => {
    creature.skills[skillId(name)] = { trained: true };
  });
  const hp = numeric(npc.derived?.pvMax);
  creature.combat = {
    ...creature.combat,
    hp: { maximum: hp, current: hp, temporary: 0 },
    passiveArmor: numeric(npc.defense?.armure),
    deflection: numeric(npc.equipment?.armure?.deflexion),
    parade: numeric(npc.defense?.parade,0),
    speed: numeric(npc.derived?.mouvement),
    initiative: numeric(npc.derived?.initiative),
    controlZone: numeric(npc.derived?.zoneControle),
    missThreshold: numeric(npc.derived?.seuilMiss),
    // The specification explicitly forbids interpreting seuilCritique=1 as a natural threshold.
    criticalThreshold: null,
    legendaryBreaks: {
      maximum: numeric(npc.legendaryBreaks?.nombre),
      current: numeric(npc.legendaryBreaks?.nombre)
    },
    minorResistances: list(npc.defense?.resistancesMineures),
    majorResistances: list(npc.defense?.resistancesMajeures),
    immunities: list(npc.defense?.immunites),
    vulnerabilities: [],
    passiveTraits: list(npc.passives?.traits).map(trait =>
      typeof trait === "string"
        ? trait
        : `${trait?.nom ?? ""} : ${trait?.description ?? ""}`
    )
  };
  const maximum = {
    action: numeric(npc.resources?.actions),
    bonusAction: numeric(npc.resources?.bonusActions),
    reaction: numeric(npc.resources?.reactions),
    movementUses: 1
  };
  creature.actionEconomy = {
    ...maximum,
    maximum,
    movementRemaining: creature.combat.speed
  };
  creature.abilities = list(npc.capacities)
    .filter(item => item && typeof item === "object" && !Array.isArray(item))
    .map((ability, index) => ({
      id: String(ability.id ?? `${npc.id}-capacity-${index}`),
      name: String(ability.name ?? "Capacité sans nom"),
      description: String(ability.description ?? ""),
      image: ability.image,
      actionType:
        (
          {
            Action: "action",
            "Bonus Action": "bonus",
            Réaction: "reaction",
            Reaction: "reaction"
          } as const
        )[ability.usage] || "automatique",
      tier: 1,
      target: "unique",
      concentration: ability.concentration === true,
      nativeCapacity: cloneNative(ability)
    }));
  creature.bossPhases = list(npc.phases)
    .filter(phase => phase && typeof phase === "object")
    .map(phase => ({
      id: phase.id,
      name: phase.nom,
      description: phase.description
    }));
  const block = StatBlock.Default();
  return {
    ...block,
    Id: String(npc.id),
    Name: creature.identity.name || "PNJ sans nom",
    Source: "Cardenveil",
    Path: "PNJ Cardenveil",
    Type: String(npc.identity?.typeCreature ?? "PNJ"),
    Player: "",
    ImageURL: npc.portrait || "",
    HP: { Value: hp, Notes: hp == null ? "PV non renseignés" : "" },
    AC: { Value: creature.combat.passiveArmor, Notes: "Armure" },
    InitiativeModifier: creature.combat.initiative,
    Description: npc.notes,
    Cardenveil: creature
  };
}
