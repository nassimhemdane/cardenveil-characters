export type CardenveilStatName = "force" | "agilite" | "esprit" | "social";
export type CreatureCategory =
  | "standard"
  | "essaim-mineur"
  | "essaim-majeur"
  | "boss"
  | "personnalisee";
export type ActionType =
  | "action"
  | "bonus"
  | "reaction"
  | "legendaire"
  | "reaction-legendaire"
  | "passive"
  | "automatique"
  | "environnementale"
  | "antre";
export type TargetType = "unique" | "multiple" | "aoe" | "soi" | "allies" | "environnement";
export type CapabilityTier = 1 | 2 | 3 | 4;

export interface CardenveilStat {
  score: number;
  overrideModifier?: number;
}

export interface CardenveilAbility {
  nativeCapacity?: import("./CardenveilNpc").NativeObject;
  id: string;
  name: string;
  description: string;
  category?: string;
  image?: string;
  actionType: ActionType;
  tier: CapabilityTier;
  target: TargetType;
  formula?: string;
  associatedStat?: CardenveilStatName;
  multiplier?: number;
  fixedBonus?: number;
  damageType?: string;
  rangeMeters?: number;
  area?: { shape: string; dimensionsMeters: number[] };
  save?: { skill: string; dc: number; success: string; failure: string };
  conditions?: string[];
  duration?: string;
  concentration?: boolean;
  resourceCost?: Record<string, number>;
  resourceName?: string;
  resourceAmount?: number;
  card?: { suit?: string; baseCost?: number; finalCost?: number; overcost?: number };
  limitedUses?: { current: number; maximum: number; recharge?: string };
    trigger?: {
      round?: number;
      hpPercentAtMost?: number;
      condition?: string;
      event?: string;
      confirmed?: boolean;
    };
  roll?: {
    missThreshold?: number;
    criticalThreshold?: number;
    advantage?: number;
    disadvantage?: number;
    exploding?: boolean;
    maximumCriticals?: number;
  };
}

export interface CardenveilEffect {
  id: string;
  sourceId?: string;
  targetId?: string;
  name: string;
  description?: string;
  category: "condition" | "elementaire" | "buff" | "debuff" | "personnalise";
  duration: number | null;
  expiration: "target-turn" | "source-turn" | "global-round" | "manual";
  modifiers?: Record<string, number>;
  saveOrAction?: string;
  concentration?: boolean;
  visibleToPlayers: boolean;
}

export interface CardenveilPlayerCard {
  id: string;
  name: string;
  suit?: "coeur" | "carreau" | "trefle" | "pique" | string;
  description?: string;
}

export interface CardenveilPlayerState {
  tokens: Record<CardenveilStatName, { current: number; maximum?: number }>;
  cards: {
    drawPile: CardenveilPlayerCard[];
    hand: CardenveilPlayerCard[];
    crystallized: CardenveilPlayerCard[];
    discard: CardenveilPlayerCard[];
    used: CardenveilPlayerCard[];
  };
  totem?: { name: string; description?: string; effects: string[] };
  concentrationAbilityIds: string[];
}

export interface CardenveilPlayerViewVisibility {
  name: boolean;
  hp: boolean;
  stats: boolean;
  abilities: boolean;
  effects: boolean;
}

export const DefaultCardenveilPlayerViewVisibility = (): CardenveilPlayerViewVisibility => ({
  name: true, hp: true, stats: false, abilities: false, effects: true
});

export const DefaultCardenveilPlayerState = (): CardenveilPlayerState => ({
  tokens: {
    force: { current: 0 }, agilite: { current: 0 },
    esprit: { current: 0 }, social: { current: 0 }
  },
  cards: { drawPile: [], hand: [], crystallized: [], discard: [], used: [] },
  concentrationAbilityIds: []
});

export interface CardenveilCreature {
  npcDefinition?: import("./CardenveilNpc").NpcDefinition;
  npcWarnings?: import("./CardenveilNpc").NpcWarning[];
  activeNpcPhases?: string[];
  npcGroupId?: string;
  schema: "cardenveil-creature";
  schemaVersion: 1;
  identity: {
    name: string;
    portrait?: string;
    description?: string;
    type?: string;
    size?: string;
    faction?: string;
    tags: string[];
    gmNotes?: string;
    combatPhilosophy?: string;
    category: CreatureCategory;
    powerLevel?: number;
    publicSheetUrl?: string;
  };
  stats: Record<CardenveilStatName, CardenveilStat>;
  skills: Record<string, { trained: boolean; overrideBonus?: number }>;
  combat: {
    hp: { current: number; maximum: number; temporary: number };
    passiveArmor: number;
    parade: number;
    deflection: number;
    ac?: number;
    speed: number;
    initiative: number;
    controlZone?: number;
    missThreshold: number;
    criticalThreshold: number;
    legendaryBreaks: { current: number; maximum: number; activation?: string };
    legendaryActions: { current: number; maximum: number };
    legendaryReactions: { current: number; maximum: number };
    resistances: string[];
    majorResistances?: string[];
    minorResistances?: string[];
    immunities: string[];
    vulnerabilities: string[];
    passiveTraits: string[];
    resources: Record<string, { current: number; maximum: number }>;
  };
  abilities: CardenveilAbility[];
  effects: CardenveilEffect[];
  bossPhases: Array<{ id: string; name: string; description: string; hpPercentAtMost?: number; round?: number }>;
  events: Array<{ id: string; name: string; description: string; trigger: string; ready: boolean; confirmed: boolean }>;
  actionEconomy: {
    action: number;
    bonusAction: number;
    reaction: number;
    movementRemaining: number;
    movementUses: number;
    maximum?: { action: number; bonusAction: number; reaction: number; movementUses: number };
  };
  effectiveTurn: number;
  tierAvailability?: { effectiveTurn: number; available: boolean; roll?: number; manual: boolean };
  // Encounter-only edits must survive a refresh from the character library.
  instanceEdits?: { armor?: number };
  playerCharacter?: boolean;
  playerState?: CardenveilPlayerState;
  playerViewVisibility?: CardenveilPlayerViewVisibility;
  library?: {
    version: number;
    isTemplate: boolean;
    lineageId: string;
    updatedAt: string;
    basedOnLineageId?: string;
    basedOnVersion?: number;
    revisions: Array<{ version: number; savedAt: string; snapshot: Record<string, unknown> }>;
  };
  sourceCharacter?: Record<string, unknown>;
}

export const cardenveilModifier = (stat: CardenveilStat): number =>
  stat.overrideModifier ?? Math.floor((stat.score - 10) / 2);

export const DefaultCardenveilCreature = (): CardenveilCreature => ({
  schema: "cardenveil-creature",
  schemaVersion: 1,
  identity: { name: "", tags: [], category: "standard" },
  stats: {
    force: { score: 10 }, agilite: { score: 10 },
    esprit: { score: 10 }, social: { score: 10 }
  },
  skills: {
    athletisme: { trained: false }, resilience: { trained: false },
    acrobaties: { trained: false }, discretion: { trained: false }, escamotage: { trained: false },
    arcanes: { trained: false }, investigation: { trained: false }, perception: { trained: false },
    culture: { trained: false }, survie: { trained: false }, persuasion: { trained: false },
    tromperie: { trained: false }, intimidation: { trained: false }, representation: { trained: false },
    perspicacite: { trained: false }, dressage: { trained: false }
  },
  combat: {
    hp: { current: 1, maximum: 1, temporary: 0 },
    passiveArmor: 0, parade: 0, deflection: 0, speed: 0, initiative: 0,
    missThreshold: 1, criticalThreshold: 20,
    legendaryBreaks: { current: 0, maximum: 0 },
    legendaryActions: { current: 0, maximum: 0 },
    legendaryReactions: { current: 0, maximum: 0 },
    resistances: [], immunities: [], vulnerabilities: [],
    passiveTraits: [], resources: {}
  },
  abilities: [], effects: [], bossPhases: [], events: [],
  actionEconomy: { action: 1, bonusAction: 1, reaction: 1, movementRemaining: 0, movementUses: 1,
    maximum: { action: 1, bonusAction: 1, reaction: 1, movementUses: 1 } },
  effectiveTurn: 0
});

/** Normalise les nombres issus des champs HTML sans trancher les règles ambiguës. */
export function NormalizeCardenveilCreature(creature: CardenveilCreature): CardenveilCreature {
  if (creature.npcDefinition) return creature;
  const numeric = (value: any, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  creature.skills = creature.skills || DefaultCardenveilCreature().skills;
  creature.bossPhases = creature.bossPhases || [];
  creature.events = creature.events || [];
  creature.playerViewVisibility = {
    ...DefaultCardenveilPlayerViewVisibility(), ...(creature.playerViewVisibility || {})
  };
  if (creature.playerCharacter) creature.playerState = normalizePlayerState(creature.playerState);
  Object.values(creature.stats).forEach(stat => {
    stat.score = numeric(stat.score, 10);
    if (stat.overrideModifier !== undefined && stat.overrideModifier !== ("" as any))
      stat.overrideModifier = numeric(stat.overrideModifier);
    else delete stat.overrideModifier;
  });
  Object.values(creature.skills || {}).forEach(skill => {
    if (skill.overrideBonus !== undefined && skill.overrideBonus !== ("" as any))
      skill.overrideBonus = numeric(skill.overrideBonus);
    else delete skill.overrideBonus;
  });
  const hp = creature.combat.hp;
  hp.maximum = numeric(hp.maximum, 1); hp.current = numeric(hp.current, hp.maximum); hp.temporary = numeric(hp.temporary);
  creature.combat.passiveArmor = numeric(creature.combat.passiveArmor);
  creature.combat.parade = numeric(creature.combat.parade);
  creature.combat.deflection = numeric(creature.combat.deflection);
  creature.combat.speed = numeric(creature.combat.speed);
  creature.combat.initiative = numeric(creature.combat.initiative);
  creature.combat.missThreshold = numeric(creature.combat.missThreshold, 1);
  creature.combat.criticalThreshold = numeric(creature.combat.criticalThreshold, 20);
  creature.combat.resources = creature.combat.resources || {};
  const economy = creature.actionEconomy || DefaultCardenveilCreature().actionEconomy;
  economy.maximum = economy.maximum || {
    action: numeric(economy.action, 1), bonusAction: numeric(economy.bonusAction, 1),
    reaction: numeric(economy.reaction, 1), movementUses: numeric(economy.movementUses, 1)
  };
  economy.maximum.action = numeric(economy.maximum.action, 1);
  economy.maximum.bonusAction = numeric(economy.maximum.bonusAction, 1);
  economy.maximum.reaction = numeric(economy.maximum.reaction, 1);
  economy.maximum.movementUses = numeric(economy.maximum.movementUses, 1);
  creature.actionEconomy = economy;
  Object.values(creature.combat.resources).forEach(resource => {
    resource.maximum = numeric(resource.maximum);
    resource.current = numeric(resource.current, resource.maximum);
  });
  creature.abilities.forEach(ability => {
    ability.tier = numeric(ability.tier, 1) as CapabilityTier;
    if (ability.fixedBonus !== undefined) ability.fixedBonus = numeric(ability.fixedBonus);
    if (ability.multiplier !== undefined) ability.multiplier = numeric(ability.multiplier, 1);
    if (ability.rangeMeters !== undefined) ability.rangeMeters = numeric(ability.rangeMeters);
    if (ability.resourceAmount !== undefined) {
      ability.resourceAmount = numeric(ability.resourceAmount);
      if (ability.resourceName) ability.resourceCost = {
        ...(ability.resourceCost || {}), [ability.resourceName]: ability.resourceAmount
      };
    }
    if (ability.save) ability.save.dc = numeric(ability.save.dc);
    if (ability.roll?.missThreshold !== undefined) ability.roll.missThreshold = numeric(ability.roll.missThreshold, 1);
    if (ability.roll?.criticalThreshold !== undefined) ability.roll.criticalThreshold = numeric(ability.roll.criticalThreshold, 20);
    if (ability.roll?.advantage !== undefined) ability.roll.advantage = numeric(ability.roll.advantage);
    if (ability.roll?.disadvantage !== undefined) ability.roll.disadvantage = numeric(ability.roll.disadvantage);
    if (ability.limitedUses) {
      ability.limitedUses.maximum = numeric(ability.limitedUses.maximum);
      ability.limitedUses.current = numeric(ability.limitedUses.current, ability.limitedUses.maximum);
    }
    if (ability.trigger?.round !== undefined) ability.trigger.round = numeric(ability.trigger.round);
    if (ability.trigger?.hpPercentAtMost !== undefined) ability.trigger.hpPercentAtMost = numeric(ability.trigger.hpPercentAtMost);
  });
  creature.bossPhases.forEach(phase => {
    if (phase.hpPercentAtMost !== undefined) phase.hpPercentAtMost = numeric(phase.hpPercentAtMost);
    if (phase.round !== undefined) phase.round = numeric(phase.round);
  });
  creature.effects.forEach(effect => {
    if (effect.duration !== null) effect.duration = numeric(effect.duration);
  });
  return creature;
}

const numberValue = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** Convertit le JSON public d'une fiche Cardenveil en combattant sans perdre la source. */
export function ImportCardenveilCharacter(source: Record<string, any>): CardenveilCreature {
  const result = DefaultCardenveilCreature();
  const stats = source.stats || {};
  const derived = source.derived || {};
  const defense = source.defense || {};
  result.identity.name = source.identity?.nom || source.name || "Personnage importé";
  result.identity.portrait = source.portrait || "";
  result.identity.description = source.narrative?.background || "";
  result.identity.type = source.identity?.race || "Personnage";
  result.identity.tags = ["PJ"];
  result.identity.category = "personnalisee";
  result.identity.publicSheetUrl = source.pageUrl || source.publicUrl;
  result.playerCharacter = true;
  result.playerState = importPlayerState(source);
  result.stats.force.score = numberValue(stats.force, 10);
  result.stats.agilite.score = numberValue(stats.agilite, 10);
  result.stats.esprit.score = numberValue(stats.esprit, 10);
  result.stats.social.score = numberValue(stats.social, 10);
  Object.entries(source.skills || {}).forEach(([name, value]: [string, any]) => {
    result.skills[name] = {
      trained: !!value?.trained,
      overrideBonus: value?.bonus !== undefined && value?.bonus !== "" ? numberValue(value.bonus) : undefined
    };
  });
  result.combat.hp.maximum = numberValue(derived.pvMax, 1);
  result.combat.hp.current = numberValue(derived.pvActuels, result.combat.hp.maximum);
  result.combat.hp.temporary = numberValue(derived.pvTemporaires);
  result.combat.speed = numberValue(derived.mouvement);
  result.combat.initiative = -50;
  result.combat.missThreshold = numberValue(derived.seuilMiss, 1);
  result.combat.passiveArmor = numberValue(defense.armure);
  result.combat.parade = numberValue(defense.parade);
  result.combat.deflection = numberValue(defense.deflexion ?? defense.déflexion);
  result.combat.ac = numberValue(defense.ac, 0) || undefined;
  result.combat.passiveTraits = [
    ...(Array.isArray(source.narrative?.traitsSpeciaux) ? source.narrative.traitsSpeciaux.map(String) : []),
    ...(source.totem?.nom ? [`Totem — ${source.totem.nom}: ${source.totem.description || ""}`] : [])
  ];
  result.actionEconomy.movementRemaining = result.combat.speed;
  result.abilities = (source.capacities || []).map((ability: any, index: number) => ({
    id: ability.id || `capacity-${index + 1}`,
    name: ability.name || `Capacité ${index + 1}`,
    description: ability.description || "",
    image: ability.image || "",
    actionType: mapUsage(ability.usage),
    tier: 1,
    target: "unique",
    formula: ability.value?.main || undefined,
    save: ability.save ? { skill: String(ability.save), dc: numberValue(ability.dc), success: "", failure: "" } : undefined,
    resourceCost: ability.cost?.total != null ? { cartes: numberValue(ability.cost.total) } : undefined,
    card: ability.cost ? {
      suit: ability.cost.color,
      baseCost: numberValue(ability.cost.base),
      finalCost: numberValue(ability.cost.total),
      overcost: numberValue(ability.cost.overcost ?? ability.cost.surcout)
    } : undefined
  }));
  result.sourceCharacter = source;
  return result;
}

function normalizePlayerState(state?: Partial<CardenveilPlayerState>): CardenveilPlayerState {
  const defaults = DefaultCardenveilPlayerState();
  const cards = state?.cards || defaults.cards;
  return {
    tokens: { ...defaults.tokens, ...(state?.tokens || {}) },
    cards: {
      drawPile: cards.drawPile || [], hand: cards.hand || [],
      crystallized: cards.crystallized || [], discard: cards.discard || [], used: cards.used || []
    },
    totem: state?.totem,
    concentrationAbilityIds: state?.concentrationAbilityIds || []
  };
}

function importPlayerState(source: Record<string, any>): CardenveilPlayerState {
  const state = DefaultCardenveilPlayerState();
  const sourceTokens = source.resources?.tokens || source.tokens || {};
  (["force", "agilite", "esprit", "social"] as CardenveilStatName[]).forEach(name => {
    const value = sourceTokens[name] ?? sourceTokens[name.charAt(0).toUpperCase() + name.slice(1)];
    if (value !== undefined) state.tokens[name] = typeof value === "object"
      ? { current: numberValue(value.current ?? value.actuels ?? value.value), maximum: value.maximum ?? value.max }
      : { current: numberValue(value) };
  });
  const cardSource = source.cards || source.resources?.cards || source.resources?.cartes || {};
  const toCards = (items: any, prefix: string): CardenveilPlayerCard[] => (Array.isArray(items) ? items : []).map((item, index) =>
    typeof item === "string" ? { id: `${prefix}-${index}`, name: item } : {
      id: item.id || `${prefix}-${index}`, name: item.name || item.nom || `Carte ${index + 1}`,
      suit: item.suit || item.enseigne || item.color || item.couleur, description: item.description
    });
  state.cards.drawPile = toCards(cardSource.drawPile || cardSource.pioche, "pioche");
  state.cards.hand = toCards(cardSource.hand || cardSource.main, "main");
  state.cards.crystallized = toCards(cardSource.crystallized || cardSource.cristallisees, "cristal");
  state.cards.discard = toCards(cardSource.discard || cardSource.defausse, "defausse");
  state.cards.used = toCards(cardSource.used || cardSource.utilisees, "utilisee");
  if (source.totem) state.totem = {
    name: source.totem.name || source.totem.nom || "Totem",
    description: source.totem.description,
    effects: Array.isArray(source.totem.effects) ? source.totem.effects.map(String) : []
  };
  return state;
}

function mapUsage(usage: unknown): ActionType {
  const value = String(usage || "").toLocaleLowerCase();
  if (value.includes("bonus")) return "bonus";
  if (value.includes("réaction") || value.includes("reaction")) return "reaction";
  if (value.includes("passif")) return "passive";
  return "action";
}
