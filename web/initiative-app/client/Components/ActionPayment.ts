import { Combatant } from "../Combatant/Combatant";

export function payAfterRoll(actor:Combatant, ability:any, paymentId?:string) {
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
  const payment = ability.cost;
  if (payment?.total>0 && !creature.playerCharacter) {
    document.querySelector<HTMLIFrameElement>(".initiative-hand")?.contentWindow?.postMessage(
      {type:"initiative-pay",paymentId,amount:payment.total,color:payment.color},location.origin);
  }
  return missing ? " · hors réserve" : "";
}
