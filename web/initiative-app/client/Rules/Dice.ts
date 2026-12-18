import { RollResult } from "./RollResult";

export const rollDie = (size: number): number =>
  Math.floor(Math.random() * size) + 1;

export class Dice {
  public static readonly ValidDicePattern =
    /^(?:(\d+)d(\d+)(?:!(\d+)?)?[\s]*([+-][\s]*\d+)?|([+-][\s]*\d+))$/;
  public static readonly GlobalDicePattern =
    /(\d+d\d+(?:!(?:\d+)?)?(?:[\s]*[+-][\s]*\d+)?|[+-][\s]*\d+)/g;
  public static readonly RollDiceExpression = (
    expression: string,
    roller: (size: number) => number = rollDie,
    maximumExplosions = 100
  ) => {
    //Taken from http://codereview.stackexchange.com/a/40996
    const match = Dice.ValidDicePattern.exec(expression);
    if (!match) {
      throw "Invalid dice notation: " + expression;
    }
    const isLooseModifier = typeof match[5] == "string";
    if (match[5] && isLooseModifier) {
      const modifier = parseInt(match[5].replace(/[\s]*/g, ""));
      const d20Roll = roller(20);
      return new RollResult([d20Roll], modifier, 20);
    }
    const howMany = typeof match[1] == "undefined" ? 1 : parseInt(match[1]);
    const dieSize = parseInt(match[2]);
    const rolls: number[] = [];
    for (let i = 0; i < howMany; i++) {
      rolls[i] = roller(dieSize);
    }
    const modifier =
      typeof match[4] == "undefined"
        ? 0
        : parseInt(match[4].replace(/[\s]*/g, ""));
    const explosions: number[] = [];
    const exploding = expression.includes("!");
    const threshold = match[3] ? parseInt(match[3]) : dieSize;
    if (exploding) {
      let pending = rolls.filter(roll => roll >= threshold).length;
      while (pending > 0 && explosions.length < maximumExplosions) {
        pending--;
        const roll = roller(dieSize);
        explosions.push(roll);
        if (roll >= threshold) pending++;
      }
    }
    return new RollResult(rolls, modifier, dieSize, explosions);
  };
}
