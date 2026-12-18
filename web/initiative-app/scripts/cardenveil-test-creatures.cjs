const ability = (id, name, actionType, tier, description, extra = {}) => ({
  id, name, actionType, tier, target: extra.target || "unique", description, ...extra
});

function creature({ id, name, type, category = "standard", hp, stats, armor, speed = 9,
  controlZone = 1.5, miss = 1, crit = 20, philosophy, skills = {}, abilities,
  breaks = 0, breakActivation = "", legendary = 0, legendaryReactions = 0,
  resistances = [], major = [], minor = [], immunities = [], vulnerabilities = [],
  traits = [], resources = {}, phases = [], events = [], effects = [], bonus = true, power = 1 }) {
  const initiative = 2 * Math.floor((stats.agilite - 10) / 2);
  const cardenveil = {
    schema: "cardenveil-creature", schemaVersion: 1,
    identity: { name, type, category, tags: ["Créature de test"], powerLevel: power, combatPhilosophy: philosophy },
    stats: Object.fromEntries(Object.entries(stats).map(([key, score]) => [key, { score }])), skills,
    combat: {
      hp: { current: hp, maximum: hp, temporary: 0 }, passiveArmor: armor, parade: 0, deflection: 0,
      speed, initiative, controlZone, missThreshold: miss, criticalThreshold: crit,
      legendaryBreaks: { current: breaks, maximum: breaks, activation: breakActivation },
      legendaryActions: { current: legendary, maximum: legendary },
      legendaryReactions: { current: legendaryReactions, maximum: legendaryReactions },
      resistances, majorResistances: major, minorResistances: minor, immunities, vulnerabilities,
      passiveTraits: traits, resources
    },
    abilities, effects, bossPhases: phases, events,
    actionEconomy: { action: 1, bonusAction: bonus ? 1 : 0, reaction: 1, movementRemaining: speed, movementUses: 1,
      maximum: { action: 1, bonusAction: bonus ? 1 : 0, reaction: 1, movementUses: 1 } },
    effectiveTurn: 0,
    library: { version: 1, isTemplate: true, lineageId: id, updatedAt: "2026-11-22T00:00:00.000Z", revisions: [] }
  };
  return {
    Id: id, Name: name, Path: "Templates Cardenveil", Source: "Cardenveil", Type: type,
    HP: { Value: hp, Notes: "" }, AC: { Value: 0, Notes: "Voir Armure" }, Speed: [`${speed} m`],
    Abilities: { Str: stats.force, Dex: stats.agilite, Con: stats.force, Int: stats.esprit, Wis: stats.esprit, Cha: stats.social },
    InitiativeModifier: initiative, DamageVulnerabilities: vulnerabilities,
    DamageResistances: [...resistances, ...major, ...minor], DamageImmunities: immunities,
    ConditionImmunities: [], Saves: [], Skills: [], Senses: [], Languages: ["Commun"], Challenge: String(power),
    Traits: [], Actions: [], Reactions: [], LegendaryActions: [], BonusActions: [], MythicActions: [],
    CustomFields: [], Description: philosophy, Player: "", Version: "3.17.4", ImageURL: "", Cardenveil: cardenveil
  };
}

const tierRule = "Paliers T1–T4 : pour utiliser une capacité Tn accessible, lancer 1d20 DD 10.";
const ruptureRule = "Rupture différée après 2 tours d’effet : Action, Bonus Action ou Action légendaire. Rupture instantanée : Réaction.";

module.exports = [...require("./cardenveil-interface-creatures.cjs")(creature, ability),
  creature({ id: "test-garde-fer", name: "Garde de fer", type: "Humanoïde", hp: 54, armor: 3, power: 2,
    stats: { force: 16, agilite: 12, esprit: 9, social: 10 }, philosophy: "Tenir la ligne et punir les déplacements.",
    skills: { Athlétisme: { trained: true }, Vigilance: { trained: true, overrideBonus: 4 } },
    resistances: ["physique"], vulnerabilities: ["mental"], traits: ["Zone de contrôle : 1,5 m.", "Miss 2 · Crit 20."], miss: 2,
    abilities: [
      ability("epee", "Épée de garde", "action", 1, "Attaque de base.", { formula: "1d8 + FOR", associatedStat: "force", damageType: "tranchant", rangeMeters: 1.5 }),
      ability("auto", "Auto-attaque", "bonus", 1, "Après une attaque de mêlée, frappe rapidement.", { formula: "1d6 + FOR", associatedStat: "force", rangeMeters: 1.5 }),
      ability("parade", "Parade", "reaction", 1, "Quand une attaque le touche, réduit les dégâts de 1d6 + FOR.", { formula: "1d6 + FOR", target: "soi" }),
      ability("opportunite", "Attaque d’opportunité", "reaction", 1, "Quand une cible quitte sa zone de contrôle.", { formula: "1d8 + FOR", associatedStat: "force", rangeMeters: 1.5 })
    ] }),

  creature({ id: "test-arcaniste-fractal", name: "Arcaniste fractal", type: "Humanoïde magique", hp: 82, armor: 1, power: 4,
    stats: { force: 8, agilite: 14, esprit: 18, social: 13 }, philosophy: "Contrôler les distances puis concentrer les dégâts.", bonus: false, crit: 19,
    skills: { Arcanes: { trained: true, overrideBonus: 7 }, Perception: { trained: true } },
    resistances: ["arcane"], immunities: ["désorientation spatiale"], vulnerabilities: ["silence"], traits: [tierRule, "Miss 1 · Crit 19."],
    effects: [{ id: "concentration", name: "Concentration", category: "buff", duration: 2, expiration: "source-turn", concentration: true, visibleToPlayers: true }],
    abilities: [
      ability("trait", "Trait fractal", "action", 1, "Attaque magique de base. [explosif]", { formula: "2d6 + ESP", associatedStat: "esprit", rangeMeters: 18, roll: { exploding: true, criticalThreshold: 19 } }),
      ability("prisme", "Prisme divergent", "action", 2, "T2, jet d’accès DD 10. Zone de 4 m.", { formula: "3d6 + ESP", associatedStat: "esprit", target: "aoe", area: { shape: "cercle", dimensionsMeters: [4] }, save: { skill: "Acrobaties", dc: 14, success: "Moitié", failure: "Aveuglé" }, conditions: ["Aveuglé"] }),
      ability("geometrie", "Géométrie impossible", "action", 3, "T3, jet d’accès DD 10. Zone maintenue 2 rounds.", { formula: "4d6 + ESP", associatedStat: "esprit", target: "aoe", duration: "2 rounds", concentration: true }),
      ability("singularite", "Singularité mineure", "action", 4, "T4, jet d’accès DD 10. Une fois par combat.", { formula: "6d6 + ESP", associatedStat: "esprit", target: "aoe", limitedUses: { current: 1, maximum: 1, recharge: "combat" } }),
      ability("harmonisation", "Harmonisation", "reaction", 1, "Quand une capacité magique est utilisée, accentue ou atténue son effet.", { formula: "1d6 + ESP", rangeMeters: 18 })
    ] }),

  creature({ id: "test-chimere-braise", name: "Chimère de braise", type: "Monstruosité", category: "elite", hp: 138, armor: 3, power: 5,
    stats: { force: 17, agilite: 13, esprit: 11, social: 8 }, philosophy: "Enfermer plusieurs adversaires puis exploser à mi-vie.",
    speed: 12, controlZone: 3, miss: 2, crit: 19, major: ["feu"], minor: ["physique"], immunities: ["brûlure"], vulnerabilities: ["froid"],
    traits: [tierRule, "Zone de contrôle : 3 m.", "Actions scriptées à 50 % PV et au round 3."],
    phases: [{ id: "coeur", name: "Cœur exposé", description: "À 50 % PV, ouvre ses plaques.", hpPercentAtMost: 50 }],
    events: [{ id: "eruption", name: "Éruption", description: "Déclenche l’éruption scriptée.", trigger: "Round 3", ready: false, confirmed: false }],
    abilities: [
      ability("morsure", "Morsure ardente", "action", 1, "Attaque de base.", { formula: "2d6 + FOR", associatedStat: "force", rangeMeters: 3 }),
      ability("griffe", "Auto-attaque de griffe", "bonus", 1, "Après la morsure.", { formula: "1d6 + FOR", associatedStat: "force", rangeMeters: 3 }),
      ability("souffle", "Souffle de scories", "action", 2, "T2, jet d’accès DD 10.", { formula: "3d6 + ESP", associatedStat: "esprit", target: "aoe", area: { shape: "cône", dimensionsMeters: [9] }, save: { skill: "Résilience", dc: 15, success: "Moitié", failure: "Brûlure" } }),
      ability("plaques", "Ouverture des plaques", "automatique", 2, "Gratuite à 50 % PV.", { formula: "4d6", target: "aoe", trigger: { hpPercentAtMost: 50 } }),
      ability("eruption", "Éruption du troisième round", "automatique", 3, "Gratuite au round 3.", { formula: "3d6", target: "aoe", trigger: { round: 3 } }),
      ability("bond", "Bond d’opportunité", "reaction", 1, "Quand une cible quitte la zone de contrôle.", { formula: "2d6 + FOR", associatedStat: "force", rangeMeters: 3 })
    ] }),

  creature({ id: "test-liche-sanctuaire", name: "Liche du sanctuaire", type: "Mort-vivant magique", category: "boss", hp: 210, armor: 2, power: 8,
    stats: { force: 9, agilite: 12, esprit: 20, social: 17 }, philosophy: "Épuiser le groupe grâce à l’antre et aux interruptions.", bonus: false,
    breaks: 3, breakActivation: ruptureRule, legendary: 3, legendaryReactions: 1, crit: 18,
    skills: { Arcanes: { trained: true, overrideBonus: 9 }, Occultisme: { trained: true, overrideBonus: 8 } },
    major: ["mental"], minor: ["magique"], resistances: ["nécrotique"], immunities: ["poison", "peur"], vulnerabilities: ["radiant"],
    traits: [tierRule, "Lair Action à l’initiative 20.", ruptureRule], resources: { âmes: { current: 4, maximum: 4 } },
    phases: [{ id: "phylactere", name: "Phylactère dévoilé", description: "À 40 % PV.", hpPercentAtMost: 40 }],
    events: [{ id: "cloches", name: "Treize coups", description: "Les ombres changent de zone.", trigger: "Événement narratif", ready: false, confirmed: false }],
    abilities: [
      ability("trait", "Trait nécrotique", "action", 1, "Attaque magique de base.", { formula: "3d6 + ESP", associatedStat: "esprit", rangeMeters: 24 }),
      ability("cercle", "Cercle d’ombres", "action", 2, "T2, jet d’accès DD 10.", { formula: "3d6 + ESP", associatedStat: "esprit", target: "aoe", conditions: ["Entravé"] }),
      ability("antre", "Ombres du sol", "antre", 1, "Lair Action au compte d’initiative 20.", { formula: "2d6", target: "aoe", trigger: { condition: "Initiative 20" } }),
      ability("pas", "Pas funèbre", "legendaire", 1, "Fin du tour d’une autre créature : téléportation de 6 m.", { target: "soi", resourceCost: { legendaire: 1 } }),
      ability("drain", "Drain spectral", "legendaire", 2, "Fin du tour d’une autre créature.", { formula: "2d6 + ESP", associatedStat: "esprit", resourceCost: { legendaire: 1 } }),
      ability("contresort", "Contre-sort sépulcral", "reaction-legendaire", 2, "Quand un sort la cible.", { resourceCost: { reactionLegendaire: 1 } }),
      ability("harmonie", "Harmonisation nécrotique", "reaction", 1, "Quand une capacité magique est utilisée.", { formula: "1d6 + ESP" })
    ] }),

  creature({ id: "test-colosse-souverain", name: "Colosse souverain", type: "Construct", category: "boss", hp: 360, armor: 5, power: 10,
    stats: { force: 21, agilite: 10, esprit: 15, social: 16 }, philosophy: "Contrôler une zone immense et forcer le groupe à se disperser.",
    speed: 7, controlZone: 5, miss: 3, crit: 18, breaks: 5, breakActivation: ruptureRule, legendary: 3, legendaryReactions: 2,
    skills: { Athlétisme: { trained: true, overrideBonus: 10 }, Intimidation: { trained: true, overrideBonus: 7 }, Résilience: { trained: true } },
    resistances: ["physique"], major: ["contondant", "déplacement forcé"], minor: ["feu", "froid", "foudre"], immunities: ["poison", "peur", "charmé"], vulnerabilities: ["sonique"],
    traits: [tierRule, "Zone de contrôle : 5 m.", ruptureRule], resources: { chargeTellurique: { current: 3, maximum: 3 } },
    phases: [{ id: "armure", name: "Armure brisée", description: "À 60 % PV.", hpPercentAtMost: 60 }, { id: "coeur", name: "Cœur souverain", description: "À 25 % PV.", hpPercentAtMost: 25 }],
    events: [{ id: "effondrement", name: "Effondrement du trône", description: "Action gratuite à 25 % PV.", trigger: "PV ≤ 25 %", ready: false, confirmed: false }],
    abilities: [
      ability("poing", "Poing souverain", "action", 1, "Attaque de base.", { formula: "3d6 + FOR", associatedStat: "force", rangeMeters: 5 }),
      ability("pietinement", "Auto-attaque : piétinement", "bonus", 1, "Après une attaque de mêlée.", { formula: "1d6 + FOR", associatedStat: "force", target: "aoe" }),
      ability("balayage", "Balayage royal", "action", 2, "T2, jet d’accès DD 10.", { formula: "4d6 + FOR", associatedStat: "force", target: "aoe", conditions: ["À terre"] }),
      ability("sentence", "Sentence tellurique", "action", 3, "T3, jet d’accès DD 10. [explosif]", { formula: "5d6 + FOR", associatedStat: "force", target: "aoe", roll: { exploding: true, maximumCriticals: 3 } }),
      ability("decret", "Décret d’annihilation", "action", 4, "T4, jet d’accès DD 10. Une fois par combat.", { formula: "8d6 + ESP", associatedStat: "esprit", target: "aoe", limitedUses: { current: 1, maximum: 1, recharge: "combat" } }),
      ability("mur", "Mur de métal", "reaction", 1, "Quand une attaque le touche.", { formula: "2d6 + FOR", target: "soi" }),
      ability("pas", "Pas du titan", "legendaire", 1, "Fin du tour d’une autre créature.", { formula: "2d6", target: "aoe", resourceCost: { legendaire: 1 } }),
      ability("orbitale", "Frappe orbitale", "legendaire", 3, "Coûte 2 actions légendaires, une fois par round.", { formula: "5d6 + FOR", resourceCost: { legendaire: 2 } }),
      ability("refus", "Refus souverain", "reaction-legendaire", 2, "Quand un contrôle survient : rupture instantanée.", { target: "soi", resourceCost: { reactionLegendaire: 1 } }),
      ability("effondrement", "Effondrement du trône", "automatique", 4, "Gratuite à 25 % PV.", { formula: "6d6", target: "aoe", trigger: { hpPercentAtMost: 25 } })
    ] })
];
