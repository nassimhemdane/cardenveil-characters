import { CardenveilCreature } from "../../common/CardenveilCreature";

export interface CardenveilBalanceEstimate {
  actionRatio: number;
  enemyDpr: number;
  targetDpr: number;
  enemyEffectiveHp: number;
  playerHp: number;
  estimatedRounds: number | null;
  burstByRound: number[];
  maximumBurst: number;
  lostPlayerActions: number;
  lostEnemyActions: number;
  warnings: string[];
  adjustments: string[];
}

const averageFormula = (formula?: string): number => {
  if (!formula) return 0;
  const match = formula.match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) return Number(formula) || 0;
  const base = Number(match[1]) * (Number(match[2]) + 1) / 2;
  const modifier = Number(match[4] || 0) * (match[3] === "-" ? -1 : 1);
  return Math.max(0, base + modifier);
};

export function estimateCardenveilBalance(creatures: CardenveilCreature[]): CardenveilBalanceEstimate {
  const players = creatures.filter(creature => creature.playerCharacter);
  const enemies = creatures.filter(creature => !creature.playerCharacter);
  const actionWeight = (creature: CardenveilCreature) =>
    creature.actionEconomy.action + creature.actionEconomy.bonusAction * 0.5 +
    creature.combat.legendaryActions.maximum * 0.5;
  const abilityAverage = (ability: CardenveilCreature["abilities"][number]) =>
    averageFormula(ability.formula) * (ability.multiplier || 1) + (ability.fixedBonus || 0);
  const strongestAtRound = (creature: CardenveilCreature, round: number) => Math.max(0,
    ...creature.abilities.filter(ability => ability.tier <= Math.min(4, round)).map(abilityAverage));
  const playerActions = players.reduce((sum, creature) => sum + actionWeight(creature), 0);
  const enemyActions = enemies.reduce((sum, creature) => sum + actionWeight(creature), 0);
  const enemyDpr = enemies.reduce((sum, creature) => {
    const strongest = Math.max(0, ...creature.abilities.map(abilityAverage));
    return sum + strongest * Math.max(1, creature.actionEconomy.action);
  }, 0);
  const playerHp = players.reduce((sum, creature) => sum + creature.combat.hp.maximum, 0);
  const targetDpr = playerHp * 0.6;
  const enemyEffectiveHp = enemies.reduce((sum, creature) => {
    const defenseFactor = 1 + Math.max(0, creature.combat.passiveArmor) / 10 +
      Math.min(0.5, creature.combat.resistances.length * 0.1) +
      Math.min(0.5, creature.combat.immunities.length * 0.15);
    const regeneration = creature.combat.passiveTraits.reduce((total, trait) => {
      const match = trait.match(/r[ée]g[ée]n[ée]ration\D*(\d+)/i);
      return total + (match ? Number(match[1]) : 0);
    }, 0);
    return sum + creature.combat.hp.maximum * defenseFactor + regeneration * 3;
  }, 0);
  const calculatedPlayerDpr = players.reduce((sum, creature) =>
    sum + Math.max(0, ...creature.abilities.map(abilityAverage)) * Math.max(1, creature.actionEconomy.action), 0);
  const estimatedPlayerDpr = calculatedPlayerDpr || playerHp * 0.2;
  const estimatedRounds = estimatedPlayerDpr > 0 ? enemyEffectiveHp * 0.8 / estimatedPlayerDpr : null;
  const actionRatio = playerActions > 0 ? enemyActions / playerActions : 0;
  const burstByRound = [1, 2, 3, 4].map(round => enemies.reduce((sum, creature) =>
    sum + strongestAtRound(creature, round) * Math.max(1, creature.actionEconomy.action), 0));
  const maximumBurst = Math.max(0, ...burstByRound);
  const effectWeight = (name: string) => {
    const normalized = name.toLocaleLowerCase();
    if (["paralysé", "paralyse", "pétrifié", "petrifie", "stun", "sommeil", "gelé", "gele", "dominé", "domine"].some(value => normalized.includes(value))) return 1;
    if (["immobilisé", "immobilise", "aveuglé", "aveugle", "apeuré", "apeure", "charmé", "charme"].some(value => normalized.includes(value))) return 0.5;
    if (["ralenti", "à terre", "a terre", "fatigué", "fatigue", "agrippé", "agrippe"].some(value => normalized.includes(value))) return 0.25;
    return 0;
  };
  const lostActions = (side: CardenveilCreature[]) => side.reduce((sum, creature) =>
    sum + creature.effects.reduce((effectSum, effect) => effectSum + effectWeight(effect.name), 0), 0);
  const lostPlayerActions = lostActions(players);
  const lostEnemyActions = lostActions(enemies);
  const warnings: string[] = [];
  if (actionRatio > 1.5) warnings.push("L’économie d’actions ennemie dépasse le ratio indicatif de 1,5×.");
  if (targetDpr > 0 && enemyDpr > targetDpr) warnings.push("Le DPR ennemi estimé dépasse 60 % des PV joueurs par round.");
  if (estimatedRounds !== null && estimatedRounds > 6) warnings.push("La résolution estimée peut être longue ; vérifiez la tankiness ennemie.");
  if (targetDpr > 0 && maximumBurst > targetDpr * 1.5) warnings.push("Le burst maximal estimé dépasse fortement la cible de dégâts soutenus.");
  const adjustments: string[] = [];
  if (actionRatio > 1.5) adjustments.push("Réduire une action ennemie ou différer un renfort.");
  if (targetDpr > 0 && enemyDpr > targetDpr) adjustments.push("Réduire les dés ou bonus fixes des capacités les plus fortes.");
  if (estimatedRounds !== null && estimatedRounds > 6) adjustments.push("Réduire les PV, l’Armure, les résistances ou la régénération ennemies.");
  return { actionRatio, enemyDpr, targetDpr, enemyEffectiveHp, playerHp, estimatedRounds,
    burstByRound, maximumBurst, lostPlayerActions, lostEnemyActions, warnings, adjustments };
}
