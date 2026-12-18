import { probablyUniqueString } from "./Toolbox";

export type NpcTier = 1 | 2 | 3 | 4 | 5 | 6;
export type NativeObject = Record<string, any>;
export interface NpcDefinition extends NativeObject {
  templateId: "cardenveil-npc";
  schemaVersion: number;
  id: string;
  identity: NativeObject;
  stats: NativeObject;
  derived: NativeObject;
  defense: NativeObject;
  resources: NativeObject;
  capacities: NativeObject[];
  weapons: NativeObject[];
  phases: NativeObject[];
}
export interface NpcWarning {
  path: string;
  message: string;
}
export const NpcTierRules = {
  1: {
    name: "Sbire",
    actions: 1,
    bonusActions: 0,
    reactions: 0,
    breaks: 0,
    draw: [0, 0],
    rank: 0,
    weight: 0.5
  },
  2: {
    name: "Mineur",
    actions: 1,
    bonusActions: 0,
    reactions: 1,
    breaks: 0,
    draw: [0, 0],
    rank: 0,
    weight: 1
  },
  3: {
    name: "Standard",
    actions: 1,
    bonusActions: 1,
    reactions: 1,
    breaks: 1,
    draw: [1, 2],
    rank: 2,
    weight: 1
  },
  4: {
    name: "Majeur",
    actions: null,
    bonusActions: null,
    reactions: null,
    breaks: 2,
    draw: [2, 3],
    rank: 3,
    weight: 1
  },
  5: {
    name: "Boss",
    actions: null,
    bonusActions: null,
    reactions: null,
    breaks: 3,
    draw: [2, 5],
    rank: 3,
    weight: 1
  },
  6: {
    name: "Calamité",
    actions: null,
    bonusActions: null,
    reactions: null,
    breaks: null,
    draw: null,
    rank: 3,
    weight: 1
  }
};
// Coûts de référence du guide de conversion PNJ §6.2 : 2 / 5 / 9.
// Les anciens coûts 4 / 9 / 14 ne doivent plus être utilisés ; un coût explicite différent est conservé avec avertissement.
export const NpcCapacityCodes = {
  AT: { color: null, cost: 0, multiplier: 0.75, rank: 0 },
  R1: { color: "red", cost: 2, multiplier: 1, rank: 1 },
  N1: { color: "black", cost: 2, multiplier: 1, rank: 1 },
  R2: { color: "red", cost: 5, multiplier: 1.3, rank: 2 },
  N2: { color: "black", cost: 5, multiplier: 1.3, rank: 2 },
  R3: { color: "red", cost: 9, multiplier: 1.6, rank: 3 },
  N3: { color: "black", cost: 9, multiplier: 1.6, rank: 3 }
};
export const cloneNative = <T>(value: T): T =>
  value === undefined ? value : JSON.parse(JSON.stringify(value));
const object = (value: any): value is NativeObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const known = (value: any): value is number =>
  typeof value === "number" && Number.isFinite(value);
const present = (value: any) => value !== undefined && value !== null;

// Arrays replace, objects merge recursively, and falsy explicit values survive.
export function mergeNpcDefaults(defaults: any, source: any): any {
  if (!present(source)) return cloneNative(defaults);
  if (!object(defaults) || !object(source)) return cloneNative(source);
  const result = cloneNative(defaults);
  Object.keys(source).forEach(key => {
    Object.defineProperty(result, key, {
      value: Object.prototype.hasOwnProperty.call(defaults, key)
        ? mergeNpcDefaults(defaults[key], source[key])
        : cloneNative(source[key]),
      enumerable: true,
      configurable: true,
      writable: true
    });
  });
  return result;
}

export function normalizeNpc(source: NativeObject): {
  definition: NpcDefinition;
  warnings: NpcWarning[];
} {
  if (!object(source)) throw new Error("Un PNJ doit être un objet JSON.");
  const warnings: NpcWarning[] = [];
  const warn = (path: string, message: string) =>
    warnings.push({ path, message });
  const defaults = {
    templateId: "cardenveil-npc",
    schemaVersion: 1,
    id: null,
    portrait: null,
    identity: {
      nom: "",
      niveau: null,
      tier: null,
      taille: "M",
      typeCreature: null
    },
    stats: { force: 10, agilite: 10, esprit: 10, social: 10 },
    derived: {
      pvMax: null,
      mouvement: null,
      initiative: null,
      zoneControle: 1.5,
      seuilMiss: 1,
      seuilCritique: 1,
      seuilPerception: null
    },
    skills: { maitrisees: [] },
    defense: {
      armure: 0,
      resistancesMineures: [],
      resistancesMajeures: [],
      immunites: [],
      vulnerabilitesMineures: [],
      vulnerabilitesMajeures: []
    },
    legendaryBreaks: { nombre: null, sacrificeSupplementaire: null },
    resources: { actions: null, bonusActions: null, reactions: null },
    weapons: [],
    equipment: {
      armes: [],
      armure: { nom: "", valeur: null, deflexion: 1 },
      autres: []
    },
    directive: { description: "", prioritesCiblage: [], conditionsDefaite: "" },
    passives: {
      pioche: 0,
      modesDeplacement: ["marche"],
      sens: [],
      effetsRegionaux: [],
      traits: []
    },
    totem: null,
    capacities: [],
    phases: [],
    loot: { feats: [] },
    abstract: {
      equivalentPj: null,
      budgetCaracteristiques: null,
      budgetVitalite: null,
      budgetOffensif: {
        global: null,
        action: null,
        bonusAction: null,
        reaction: null
      }
    },
    narrative: {},
    notes: ""
  };
  const definition: NpcDefinition = mergeNpcDefaults(defaults, source);
  // Invalid typed sections are preserved too; report them instead of silently coercing.
  Object.keys(defaults).forEach(key => {
    if (object(defaults[key]) && !object(definition[key]))
      warn(key, "Objet attendu ; valeur conservée.");
    if (Array.isArray(defaults[key]) && !Array.isArray(definition[key]))
      warn(key, "Tableau attendu ; valeur conservée.");
  });
  if (!present(source.id)) definition.id = probablyUniqueString();
  if (definition.templateId !== "cardenveil-npc")
    warn("templateId", "Format PNJ attendu.");
  if (definition.schemaVersion !== 1)
    warn("schemaVersion", "Version non prise en charge : données conservées.");
  const tier = NpcTierRules[definition.identity?.tier];
  if (present(definition.identity?.tier) && !tier)
    warn("identity.tier", "Le tier doit être un entier de 1 à 6.");
  const resolve = (section: string, key: string, value: any) => {
    if (object(definition[section]) && !present(source[section]?.[key]))
      definition[section][key] = value;
  };
  if (tier) {
    ["actions", "bonusActions", "reactions"].forEach(key => {
      resolve("resources", key, tier[key]);
      if (present(tier[key]) && definition.resources?.[key] !== tier[key])
        warn(
          `resources.${key}`,
          "Valeur différente de la règle du tier ; valeur explicite conservée."
        );
    });
    resolve("legendaryBreaks", "nombre", tier.breaks);
    if (
      present(tier.breaks) &&
      definition.legendaryBreaks?.nombre !== tier.breaks
    )
      warn("legendaryBreaks.nombre", "Nombre différent de celui du tier.");
    if (
      tier.draw &&
      (definition.passives?.pioche < tier.draw[0] ||
        definition.passives?.pioche > tier.draw[1])
    )
      warn("passives.pioche", "Pioche en dehors de la plage de ce tier.");
    if (definition.identity.tier < 4 && definition.totem !== null)
      warn("totem", "Un Totem n'est accessible qu'à partir du T4.");
  }
  Object.entries(definition.stats || {}).forEach(([key, value]) => {
    if (!known(value))
      warn(`stats.${key}`, "Caractéristique numérique attendue.");
    if (definition.identity?.tier === 1 && value !== 10)
      warn(
        `stats.${key}`,
        "Un Sbire a normalement 10 ; valeur explicite conservée."
      );
  });
  const agility = definition.stats?.agilite;
  const spirit = definition.stats?.esprit;
  if (known(agility)) {
    resolve("derived", "mouvement", Math.ceil(5 + agility / 2));
    resolve("derived", "initiative", 2 * Math.floor((agility - 10) / 2));
    resolve(
      "derived",
      "seuilMiss",
      1 + Math.floor(Math.max(0, 10 - agility) / 2)
    );
  }
  if (known(spirit))
    resolve("derived", "seuilPerception", 10 + Math.floor((spirit - 10) / 2));
  const stats = ["force", "agilite", "esprit", "social"].map(
    key => definition.stats?.[key]
  );
  if (stats.every(known))
    resolve(
      "abstract",
      "budgetCaracteristiques",
      stats.reduce((sum, value) => sum + value, 0)
    );
  if (object(definition.equipment)) {
    if (!present(source.equipment?.armes))
      definition.equipment.armes = cloneNative(
        Array.isArray(definition.weapons) ? definition.weapons : []
      );
    if (
      object(definition.equipment.armure) &&
      !present(source.equipment?.armure?.valeur)
    )
      definition.equipment.armure.valeur = definition.defense?.armure ?? null;
  }
  const arrays = ["weapons", "capacities", "phases"];
  const elementDefaults = {
    weapons: {
      nom: "",
      de: null,
      caracteristique: "",
      bonusDegats: 0,
      typeDegats: [],
      proprietes: []
    },
    capacities: {
      name: "",
      image: "",
      description: "",
      incantation: null,
      save: null,
      concentration: false,
      trigger: null
    },
    phases: {
      nom: "",
      declencheur: "",
      description: "",
      modifications: {},
      capacitesDebloquees: [],
      capacitesDesactivees: []
    }
  };
  arrays.forEach(key => {
    if (!Array.isArray(definition[key])) return;
    definition[key].forEach((item, index) => {
      if (!object(item)) {
        warn(`${key}.${index}`, "Objet attendu ; contenu conservé.");
        return;
      }
      item = definition[key][index] = mergeNpcDefaults(
        elementDefaults[key],
        item
      );
      if (!present(item.id)) item.id = `${definition.id}-${key}-${index + 1}`;
    });
  });
  if (object(definition.equipment) && !present(source.equipment?.armes))
    definition.equipment.armes = cloneNative(
      Array.isArray(definition.weapons) ? definition.weapons : []
    );
  if (Array.isArray(definition.capacities))
    definition.capacities.forEach((ability, index) => {
      if (!object(ability)) return;
      const code = NpcCapacityCodes[ability.code];
      if (code) {
        if (!present(ability.cost)) ability.cost = {};
        if (object(ability.cost)) {
          if (!present(ability.cost.color)) ability.cost.color = code.color;
          if (!present(ability.cost.total)) ability.cost.total = code.cost;
          if (ability.cost.total !== code.cost)
            warn(
              `capacities.${index}.cost.total`,
              "Coût différent du coût de référence, conservé."
            );
        }
        if (tier && code.rank > tier.rank)
          warn(
            `capacities.${index}.code`,
            "Capacité non accessible à ce tier."
          );
      }
      if (Array.isArray(ability.damage))
        ability.damage.forEach((damage, component) => {
          if (
            !object(damage) ||
            !["DB", "VB", "FIXED"].includes(damage.mode) ||
            !known(damage.value) ||
            damage.value < 0
          )
            warn(
              `capacities.${index}.damage.${component}`,
              "Composante de dégâts incomplète ou inconnue, conservée."
            );
          if (
            damage?.mode === "DB" &&
            !(
              Array.isArray(definition.weapons) &&
              definition.weapons.some(weapon => weapon?.id === damage.weaponId)
            )
          )
            warn(
              `capacities.${index}.damage.${component}.weaponId`,
              "Source de DB introuvable."
            );
        });
    });
  ["resources", "legendaryBreaks"].forEach(section => {
    Object.entries(definition[section] || {}).forEach(([key, value]) => {
      if (key === "sacrificeSupplementaire" || !present(value)) return;
      if (!Number.isInteger(value) || Number(value) < 0)
        warn(`${section}.${key}`, "Compteur entier non négatif attendu.");
    });
  });
  const budget = definition.abstract?.budgetOffensif;
  if (object(budget)) {
    const terms = [
      definition.resources?.actions,
      budget.action,
      definition.resources?.bonusActions,
      budget.bonusAction,
      definition.resources?.reactions,
      budget.reaction
    ];
    if (terms.every(known)) {
      const total =
        terms[0] * terms[1] + terms[2] * terms[3] + terms[4] * terms[5] * 0.5;
      if (!present(source.abstract?.budgetOffensif?.global))
        budget.global = total;
      else if (budget.global !== total)
        warn(
          "abstract.budgetOffensif.global",
          "Budget différent de la somme pondérée, conservé."
        );
    }
  }
  return { definition, warnings };
}

export const isNpcSource = (source: NativeObject) =>
  source?.templateId === "cardenveil-npc" ||
  (source?.templateId == null &&
    (present(source?.identity?.tier) ||
      present(source?.identity?.typeCreature)));
