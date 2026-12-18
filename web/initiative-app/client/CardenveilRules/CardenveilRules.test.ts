import { DefaultCardenveilCreature, ImportCardenveilCharacter, cardenveilModifier } from "../../common/CardenveilCreature";
import { rollCardenveilDice, rollNpcTargetedAttack, rollNpcWithAdvantage, rollNpcWithEdge, RandomSource } from "./DiceEngine";
import { DefaultPhaseState, abilityIsUnlocked, adjustCustomResource, consumeCardenveilAbility, hasDamageType, mitigateDamage, nextPhase, previousPhase, rechargeLimitedUses, rollTierAvailability, spendAction, tickEffects, triggerIsReady } from "./EncounterRules";
import { getSaveBonus } from "./SavingThrows";
import { estimateCardenveilBalance } from "./BalanceEstimator";

class SequenceRandom implements RandomSource {
  constructor(private values: number[]) {}
  nextInt(): number { const value = this.values.shift(); if (value == null) throw new Error("Séquence épuisée"); return value; }
}

describe("règles Cardenveil", () => {
  test("calcule ou surcharge les modificateurs", () => {
    expect(cardenveilModifier({ score: 9 })).toBe(-1);
    expect(cardenveilModifier({ score: 18 })).toBe(4);
    expect(cardenveilModifier({ score: 18, overrideModifier: 7 })).toBe(7);
  });

  test("importe le JSON existant sans l'altérer", () => {
    const source = { id: "hero", identity: { nom: "Héroïne", race: "Humaine" },
      stats: { force: 18, agilite: 12, esprit: 8, social: 14 },
      derived: { pvMax: 60, pvActuels: 42, pvTemporaires: 3, mouvement: 6, initiativeBonus: 2 },
      defense: { armure: 4, parade: 3 }, capacities: [{ name: "Riposte", usage: "Réaction", description: "Contre-attaque." }] };
    const creature = ImportCardenveilCharacter(source);
    expect(creature.identity.name).toBe("Héroïne");
    expect(creature.combat.hp).toEqual({ maximum: 60, current: 42, temporary: 3 });
    expect(creature.abilities[0].actionType).toBe("reaction");
    expect(creature.sourceCharacter).toBe(source);
  });

  test("enchaîne les dés explosifs jusqu'à arrêt", () => {
    const roll = rollCardenveilDice({ count: 1, sides: 6, exploding: true, criticalThreshold: 6 }, new SequenceRandom([6, 6, 3]));
    expect(roll.dice).toEqual([6]);
    expect(roll.explosions).toEqual([6, 3]);
    expect(roll.total).toBe(15);
  });

  test("applique le plancher zéro ou autorise les formules négatives", () => {
    const floored = rollCardenveilDice({ count: 1, sides: 6, modifier: -10 }, new SequenceRandom([1]));
    const negative = rollCardenveilDice({ count: 1, sides: 6, modifier: -10, allowNegative: true }, new SequenceRandom([1]));
    expect(floored.total).toBe(0);
    expect(negative.total).toBe(-9);
  });

  test("applique MISS et CRIT PNJ à tous les dés sans annuler les dégâts", () => {
    const miss = rollNpcTargetedAttack({ count: 3, sides: 6, missThreshold: 1, criticalThreshold: 6, modifier: 2 }, new SequenceRandom([1, 5, 4]));
    expect(miss.outcome).toBe("miss"); expect(miss.resolvedDice).toEqual([1, 1, 1]); expect(miss.total).toBe(5);
    const critical = rollNpcTargetedAttack({ count: 2, sides: 8, missThreshold: 1, criticalThreshold: 8 }, new SequenceRandom([8, 2]));
    expect(critical.outcome).toBe("critical"); expect(critical.resolvedDice).toEqual([8, 8]);
  });

  test("utilise 3 jets puis 2 jets supplémentaires par avantage PNJ", () => {
    let value = 0;
    const result = rollNpcWithAdvantage(2, () => ++value, roll => roll);
    expect(result.all).toHaveLength(5); expect(result.retained).toBe(5);
  });

  test("retient le pire jet au désavantage et annule les niveaux opposés", () => {
    let value = 6;
    const disadvantaged = rollNpcWithEdge(0, 2, () => --value, roll => roll);
    expect(disadvantaged.all).toHaveLength(5);
    expect(disadvantaged.retained).toBe(1);
    expect(disadvantaged.selection).toBe("worst");

    let neutralValue = 0;
    const neutral = rollNpcWithEdge(2, 2, () => ++neutralValue, roll => roll);
    expect(neutral.all).toEqual([1]);
    expect(neutral.selection).toBe("normal");
  });

  test("alterne phase MJ puis joueurs et permet le retour arrière", () => {
    const gm = DefaultPhaseState();
    const players = nextPhase(gm); expect(players.phase).toBe("players"); expect(players.round).toBe(1);
    const round2 = nextPhase(players); expect(round2.phase).toBe("gm"); expect(round2.round).toBe(2);
    expect(previousPhase(round2).phase).toBe("players");
  });

  test("autorise uniquement les conversions descendantes d'actions", () => {
    expect(spendAction({ action: 1, bonusAction: 0, reaction: 0, movementRemaining: 0, movementUses: 0 }, "reaction"))
      .toEqual({ action: 0, bonusAction: 0, reaction: 0, movementRemaining: 0, movementUses: 0 });
    expect(spendAction({ action: 0, bonusAction: 0, reaction: 1, movementRemaining: 0, movementUses: 0 }, "action")).toBeNull();
  });

  test("gère les ressources normales et les dépenses anticipées", () => {
    const resource = { current: 1, maximum: 3 };
    expect(adjustCustomResource(resource, -2)).toEqual({ current: 0, maximum: 3 });
    expect(adjustCustomResource(resource, -2, true)).toEqual({ current: -1, maximum: 3 });
    expect(adjustCustomResource(resource, 10)).toEqual({ current: 3, maximum: 3 });
  });

  test("consomme action, ressource et usage limité lors d'une capacité", () => {
    const creature = DefaultCardenveilCreature();
    creature.effectiveTurn = 2;
    creature.combat.resources.mana = { current: 3, maximum: 5 };
    creature.abilities.push({ id: "sort", name: "Sort", description: "", actionType: "action", tier: 2,
      target: "unique", resourceCost: { mana: 2 }, limitedUses: { current: 1, maximum: 1 } });
    const used = consumeCardenveilAbility(creature, "sort")!;
    expect(used.actionEconomy.action).toBe(0);
    expect(used.combat.resources.mana.current).toBe(1);
    expect(used.abilities[0].limitedUses?.current).toBe(0);
    expect(consumeCardenveilAbility(used, "sort")).toBeNull();
  });

  test("recharge les usages uniquement au moment explicitement configuré", () => {
    const creature = DefaultCardenveilCreature();
    creature.abilities = [
      { id: "tour", name: "Tour", description: "", actionType: "action", tier: 1,
        target: "unique", limitedUses: { current: 0, maximum: 2, recharge: "turn" } },
      { id: "manuel", name: "Manuel", description: "", actionType: "action", tier: 1,
        target: "unique", limitedUses: { current: 0, maximum: 1, recharge: "manual" } }
    ];
    const recharged = rechargeLimitedUses(creature, "turn");
    expect(recharged.abilities[0].limitedUses?.current).toBe(2);
    expect(recharged.abilities[1].limitedUses?.current).toBe(0);
    expect(rechargeLimitedUses(recharged, "round")).toBe(recharged);
  });

  test("refuse une capacité verrouillée ou sans ressource", () => {
    const creature = DefaultCardenveilCreature();
    creature.abilities.push({ id: "t3", name: "T3", description: "", actionType: "action", tier: 3,
      target: "unique", resourceCost: { mana: 1 } });
    expect(consumeCardenveilAbility(creature, "t3")).toBeNull();
    creature.effectiveTurn = 3;
    expect(consumeCardenveilAbility(creature, "t3")).toBeNull();
  });

  test("déverrouille les capacités selon le tour effectif", () => {
    const ability = { ...DefaultCardenveilCreature().abilities[0], tier: 3 } as any;
    expect(abilityIsUnlocked(ability, 2)).toBe(false); expect(abilityIsUnlocked(ability, 3)).toBe(true);
  });

  test("résout la disponibilité DC 10 et les déclencheurs sans automatisation irréversible", () => {
    expect(rollTierAvailability(() => 9).available).toBe(false);
    expect(rollTierAvailability(() => 10).available).toBe(true);
    const ability: any = { trigger: { round: 3, hpPercentAtMost: 50 } };
    expect(triggerIsReady(ability, { round: 3, hpCurrent: 51, hpMaximum: 100, conditions: [] })).toBe(false);
    expect(triggerIsReady(ability, { round: 3, hpCurrent: 50, hpMaximum: 100, conditions: [] })).toBe(true);
    const eventAbility: any = { trigger: { event: "allié mort" } };
    expect(triggerIsReady(eventAbility, { round: 1, hpCurrent: 1, hpMaximum: 1, conditions: [] })).toBe(false);
    eventAbility.trigger.confirmed = true;
    expect(triggerIsReady(eventAbility, { round: 1, hpCurrent: 1, hpMaximum: 1, conditions: [] })).toBe(true);
  });

  test("calcule les sauvegardes Cardenveil et accepte une surcharge", () => {
    const creature = DefaultCardenveilCreature(); creature.stats.force.score = 18;
    expect(getSaveBonus(creature, "athletisme")).toBe(4);
    expect(getSaveBonus(creature, "athletisme", true)).toBe(8);
    expect(getSaveBonus(creature, "athletisme", true, 11)).toBe(11);
  });

  test("applique Parade avant Armure puis les PV temporaires", () => {
    const result = mitigateDamage({ amount: 20, parade: 3, armor: 5, deflection: 2, temporaryHp: 4, currentHp: 30 });
    expect(result.afterParade).toBe(17); expect(result.afterArmor).toBe(12);
    expect(result.afterDeflection).toBe(10); expect(result.finalDamage).toBe(10);
    expect(result.temporaryAbsorbed).toBe(4); expect(result.hpDamage).toBe(6);
    expect(result.temporaryHp).toBe(0); expect(result.currentHp).toBe(24);
  });

  test("compare les types de dégâts sans dépendre de la casse ou des espaces", () => {
    expect(hasDamageType([" Feu ", "Froid"], "feu")).toBe(true);
    expect(hasDamageType(["Feu"], " FEU ")).toBe(true);
    expect(hasDamageType(["Feu"], "")).toBe(false);
  });

  test("décompte les effets sur le bon tour seulement", () => {
    const effects: any[] = [{ id: "e", name: "Ralenti", category: "condition", duration: 2,
      expiration: "target-turn", targetId: "a", visibleToPlayers: true }];
    expect(tickEffects(effects, "target-turn", "b")[0].duration).toBe(2);
    expect(tickEffects(effects, "target-turn", "a")[0].duration).toBe(1);
    expect(tickEffects(tickEffects(effects, "target-turn", "a"), "target-turn", "a")).toEqual([]);
  });

  test("présente l'équilibrage comme estimation et signale les ratios dangereux", () => {
    const player = DefaultCardenveilCreature(); player.playerCharacter = true; player.combat.hp.maximum = 100;
    player.effects.push({ id: "stun", name: "Stun", category: "condition", duration: 1,
      expiration: "target-turn", visibleToPlayers: true });
    const enemy = DefaultCardenveilCreature(); enemy.actionEconomy.action = 4;
    enemy.combat.hp.maximum = 200; enemy.combat.passiveArmor = 5;
    enemy.abilities.push({ id: "a", name: "Frappe", description: "", actionType: "action", tier: 1,
      target: "unique", formula: "4d10", fixedBonus: 20 });
    const estimate = estimateCardenveilBalance([player, enemy]);
    expect(estimate.actionRatio).toBeGreaterThan(1.5);
    expect(estimate.enemyEffectiveHp).toBe(300);
    expect(estimate.burstByRound).toHaveLength(4);
    expect(estimate.maximumBurst).toBeGreaterThan(0);
    expect(estimate.lostPlayerActions).toBe(1);
    expect(estimate.adjustments.length).toBeGreaterThan(0);
    expect(estimate.warnings.length).toBeGreaterThan(0);
  });
});
