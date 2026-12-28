import { Combatant } from "../Combatant/Combatant";

// Spend the action economy only: the GM discards cards by hand.
export function payAfterRoll(actor:Combatant, ability:any) {
  if (!actor) return "";
  const block = actor.StatBlock();
  const creature = block.Cardenveil;
  if (!creature) return "";
  const economy = {...creature.actionEconomy};
  const defaults = {"Action":"actions","Bonus Action":"bonusActions","Réaction":"reactions",
    action:"actions",bonus:"bonusActions",reaction:"reactions"};
  const usage = defaults[ability.usage || ability.actionType];
  const cost = ability.resourceCost ?? (usage ? {[usage]:1} : {});
  let missing = false;
  for (const [plural,key] of Object.entries({actions:"action",bonusActions:"bonusAction",reactions:"reaction"})) {
    const count = Number(cost[plural]);
    if (!Number.isInteger(count) || count<=0) continue;
    const available = economy[key] || 0;
    if (available<count) missing = true;
    economy[key] = Math.max(0,available-count);
  }
  actor.StatBlock({...block,Cardenveil:{...creature,actionEconomy:economy}});
  return missing ? " · hors réserve" : "";
}
