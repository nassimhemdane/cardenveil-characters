import { healthTier } from "../Combatant/ToPlayerViewCombatantState";
import { splitRolls } from "./RollNotation";
import { EventLog } from "../Widgets/EventLog";
import { buildEncounter } from "../test/buildEncounter";
import { InitializeTestSettings } from "../test/InitializeTestSettings";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { payAfterRoll } from "./ActionPayment";

test("frontières des cinq états et défaite séparée",()=>{
  expect([100,99,75,74,50,49,25,24,10,1,0].map(n=>healthTier(n,100).label)).toEqual(
    ["Healthy","Hurt","Hurt","Wounded","Wounded","Bloodied","Bloodied","Near death","Near death","Near death","Defeated"]);
});
test("formules en prose, coût en cartes et distance ignorés",()=>{
  const parts=splitRolls("2,5 DB puis 13d6 VB à 1,5 m, 1d8 + 4 et 2d6 PV temporaires.");
  const rolls=parts.flatMap(part=>typeof part==="string"?[]:[part.component]);
  expect(rolls.map(x=>[x.mode,x.value])).toEqual([["DB",2.5],["VB",13],["DICE",1],["VB",2]]);
  expect(rolls[2].bonus).toBe(4);
  expect(rolls[3].nonDamage).toBe(true);
});
test("initiative saisie, tour commun sur la moyenne et annulation de la dépense",async()=>{
  InitializeTestSettings();
  const encounter=buildEncounter();
  [1,3,1].forEach((tier,index)=>{
    const id=tier===1?"groupe":"boss";
    encounter.AddCombatantFromStatBlock(NpcToStatBlock({id,identity:{nom:id,tier},resources:{actions:1}}));
  });
  const [a,b,d]=encounter.Combatants();
  a.Initiative(17); b.Initiative(12); d.Initiative(3);
  const flow=encounter.EncounterFlow;
  flow.StartEncounter();
  expect(flow.ActiveCombatant()).toBe(b);
  expect(a.Initiative()).toBe(17);
  await flow.NextTurn(async()=>{});
  expect(flow.CardenveilActedCombatantIds()).toEqual(expect.arrayContaining([a.Id,b.Id,d.Id]));
  expect(d.StatBlock().Cardenveil.effectiveTurn).toBe(1);
  const log=new EventLog();
  const restore=encounter.checkpoint();
  const hand=document.createElement("iframe");
  hand.className="initiative-hand";
  document.body.append(hand);
  const post=jest.spyOn(hand.contentWindow!,"postMessage");
  payAfterRoll(a,{usage:"Action",cost:{total:5,color:"red"}});
  expect(post).not.toHaveBeenCalled();
  hand.remove();
  log.AddEvent("Action",restore);
  expect(a.StatBlock().Cardenveil.actionEconomy.action).toBe(0);
  log.UndoLast();
  expect(encounter.Combatants().find(m=>m.Id===a.Id).StatBlock().Cardenveil.actionEconomy.action).toBe(1);
  encounter.EncounterFlow.EndEncounter();
});
