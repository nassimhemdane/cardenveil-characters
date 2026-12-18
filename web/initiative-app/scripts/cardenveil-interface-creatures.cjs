// Three complementary manual test fixtures, using the normal creature format.
module.exports = (creature, ability) => {
  const sentinel = creature({
    id: "demo-sentinelle-prismatique", name: "Sentinelle prismatique", type: "Construction", hp: 84, armor: 4, power: 3,
    stats: { force: 18, agilite: 14, esprit: 12, social: 10 },
    philosophy: "Tester les actions, les couleurs, l’armure et les ressources.",
    skills: { Athlétisme: { trained: true, overrideBonus: 6 }, Vigilance: { trained: true, overrideBonus: 3 } },
    resources: { charges: { current: 3, maximum: 3 } },
    major: ["physique"], minor: ["foudre"], vulnerabilities: ["acide"],
    traits: ["Diagnostic : lancer 1d20 + 4 pour la Force, 1d20 + 2 pour l’Agilité, 1d20 + 1 pour l’Esprit et 1d20 + 0 pour le Social.", "Autotest du parseur : 2d6 + 3 ; 1d8 - 2 ; 1d6!6+1. Les expressions doivent être cliquables."],
    effects: [{ id: "demo-garde", name: "Garde prismatique", description: "Un effet visible pendant deux rounds.", category: "buff", duration: 2, expiration: "global-round", visibleToPlayers: true }],
    abilities: [
      ability("marteau", "Marteau prismatique", "action", 1, "Frappe de mêlée : 1d8 + 4 dégâts physiques. Tester le jet dans ce texte puis le bouton de capacité.", { formula: "1d8 + FOR", associatedStat: "force", damageType: "physique", rangeMeters: 2 }),
      ability("charge", "Charge lumineuse", "bonus", 1, "Dépenser une charge et lancer 1d6 + 2. Trois utilisations par rencontre.", { formula: "1d6 + 2", resourceCost: { charges: 1 }, limitedUses: { current: 3, maximum: 3, recharge: "encounter" } }),
      ability("parade", "Parade de verre", "reaction", 1, "Réduire les dégâts de 1d6 + 3. Une réaction dépensée avant son tour reste dépensée jusqu’au round suivant.", { formula: "1d6 + 3", target: "soi" })
    ]
  });
  sentinel.Cardenveil.combat.parade = 3;
  sentinel.Cardenveil.combat.deflection = 2;
  sentinel.Cardenveil.combat.hp.temporary = 8;

  const weaver = creature({
    id: "demo-tisseuse-brumes", name: "Tisseuse des brumes", type: "Esprit", category: "essaim-majeur", hp: 96, armor: 2, speed: 12, power: 5,
    stats: { force: 8, agilite: 18, esprit: 18, social: 16 },
    philosophy: "Tester les zones, avantages, déclencheurs, sauvegardes et recharges.",
    skills: { Arcanes: { trained: true, overrideBonus: 7 }, Discrétion: { trained: true, overrideBonus: 6 } },
    resistances: ["froid"], immunities: ["poison"], vulnerabilities: ["feu"],
    resources: { brume: { current: 4, maximum: 4 } },
    traits: ["Dissimulation : 1d20 + 6. Influence : 1d20 + 3. Faiblesse : 1d20 - 1.", "Comparer 2d6+4, 2d6 - 2 et 1d6!6+2 : le mode simple et le mode Atelier affichent le même résultat."],
    effects: [{ id: "demo-voile", name: "Voile caché", category: "buff", duration: null, expiration: "manual", visibleToPlayers: false }],
    abilities: [
      ability("aiguille", "Aiguille chanceuse", "action", 1, "Attaque avec avantage : 2d6 + 4. Le journal indique le meilleur des jets complets.", { formula: "2d6 + ESP", associatedStat: "esprit", roll: { advantage: 1, disadvantage: 0 } }),
      ability("nuage", "Nuage explosif", "action", 1, "Zone circulaire de 3 m : 2d6!6+2. Sauvegarde d’Acrobaties DD 14 ; moitié des dégâts en réussite.", { formula: "2d6!6+2", target: "aoe", roll: { exploding: true, criticalThreshold: 6, maximumCriticals: 3 }, area: { shape: "cercle", dimensionsMeters: [3] }, save: { skill: "Acrobaties", dc: 14, success: "Moitié", failure: "Aveuglé" }, conditions: ["Aveuglé"], duration: "2 rounds", concentration: true, resourceCost: { brume: 1 } }),
      ability("pas", "Pas de brume", "bonus", 1, "Lancer 1d4 + 2 et se déplacer. Usage rechargé à chaque tour.", { formula: "1d4 + 2", target: "soi", limitedUses: { current: 1, maximum: 1, recharge: "turn" } }),
      ability("echo", "Écho incertain", "reaction", 1, "Réaction avec désavantage : 1d8 + 2, une fois par round.", { formula: "1d8+2", roll: { disadvantage: 1 }, limitedUses: { current: 1, maximum: 1, recharge: "round" } }),
      ability("tempete", "Tempête du troisième round", "automatique", 1, "Déclencheur round 3 : 3d6 + 4. Indisponible pendant les deux premiers rounds.", { formula: "3d6 + 4", target: "aoe", trigger: { round: 3 } })
    ]
  });
  weaver.Cardenveil.actionEconomy.action = 2;
  weaver.Cardenveil.actionEconomy.maximum.action = 2;

  const hydra = creature({
    id: "demo-hydre-eclats", name: "Hydre des éclats", type: "Monstruosité", category: "boss", hp: 240, armor: 6, speed: 8, power: 9,
    stats: { force: 22, agilite: 10, esprit: 16, social: 18 },
    philosophy: "Tester les réserves légendaires, phases, événements et usages manuels.",
    breaks: 2, breakActivation: "Après deux tours de contrôle, dépenser une rupture pour se libérer.", legendary: 3,
    major: ["physique"], minor: ["magique"], immunities: ["peur"], vulnerabilities: ["radiant"],
    resources: { éclats: { current: 5, maximum: 5 } },
    traits: ["Régénération 5. Tester le texte : 1d20 + 6 pour la Force et 1d20 + 4 pour le Social.", "Sous 50 % de PV, la phase Cœur ouvert devient disponible. L’événement du round 3 exige une confirmation MJ."],
    phases: [{ id: "demo-coeur", name: "Cœur ouvert", description: "Sous 50 % de PV : tester 4d6 + 6.", hpPercentAtMost: 50 }, { id: "demo-furie", name: "Furie du quatrième round", description: "Nouvelle tactique au round 4.", round: 4 }],
    events: [{ id: "demo-pluie", name: "Pluie d’éclats", description: "Au round 3 : confirmer puis résoudre 3d6 + 3.", trigger: "Round 3", ready: false, confirmed: false }],
    abilities: [
      ability("morsure", "Morsure d’éclats", "action", 1, "Frappe : 2d8 + 6. Tester un jet de Force sur la fiche.", { formula: "2d8 + FOR", associatedStat: "force" }),
      ability("rugissement", "Rugissement", "bonus", 1, "Lancer 1d6 + 4. L’effet inflige la peur pendant un round.", { formula: "1d6+4", conditions: ["Apeuré"], duration: "1 round" }),
      ability("reflet", "Reflet défensif", "reaction", 1, "Absorber 1d8 + 3 dégâts. Consomme un éclat.", { formula: "1d8+3", target: "soi", resourceCost: { éclats: 1 } }),
      ability("queue", "Queue légendaire", "legendaire", 1, "En fin de tour adverse : 2d6 + 6. Coûte une action légendaire.", { formula: "2d6 + FOR", associatedStat: "force" }),
      ability("prisme", "Prisme souverain", "legendaire", 1, "Zone : 4d6 + 3. Coûte une action légendaire et un éclat ; recharge manuelle.", { formula: "4d6+3", target: "aoe", resourceCost: { éclats: 1 }, limitedUses: { current: 1, maximum: 1, recharge: "manual" } }),
      ability("coeur", "Éclatement du cœur", "automatique", 1, "Uniquement sous 50 % de PV : 4d6 + 6.", { formula: "4d6+6", target: "aoe", trigger: { hpPercentAtMost: 50 } }),
      ability("antre", "Cristaux de l’antre", "antre", 1, "Après confirmation MJ : 3d6 + 3.", { formula: "3d6+3", target: "aoe", trigger: { event: "Pluie d’éclats", confirmed: false } })
    ]
  });
  hydra.Cardenveil.combat.parade = 4;
  hydra.Cardenveil.combat.deflection = 2;
  return [sentinel, weaver, hydra].map(item => {
    item.Cardenveil.identity.tags.push("Parcours interface");
    item.AC = { Value: item.Cardenveil.combat.passiveArmor, Notes: "Armure" };
    return item;
  });
};
