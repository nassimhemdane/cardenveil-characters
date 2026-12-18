import { RollResult } from "../Rules/RollResult";
import { diceResult } from "./RollDicePrompt";

test.each([
  new RollResult([13],0,20),new RollResult([2,5],0,6),
  new RollResult([4],2,8),new RollResult([3,8,9],-4,10),
  new RollResult([1,3,6],0,6)
])('publie le jet original dans le journal central : %p',result=>{
  const reroll = jest.fn();
  const view = diceResult(result, "formule", reroll);
  const rolls = [...result.Rolls, ...result.Explosions];
  expect(view).toMatchObject({
    total: result.Total, rolls, diceTypes: rolls.map(() => result.DieSize),
    keptCount: result.Rolls.length, formula: "formule"
  });
  expect(reroll).not.toHaveBeenCalled();
  view.reroll();
  expect(reroll).toHaveBeenCalledTimes(1);
});
