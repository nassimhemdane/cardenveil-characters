import * as React from "react";
import { Combatant } from "../Combatant/Combatant";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { InitiativeTrackerContext } from "./InitiativeTrackerContext";
export function CompactHealth({combatant}:{combatant:Combatant}){
 const tracker=React.useContext(InitiativeTrackerContext);
 const hp=useSubscription(combatant.CurrentHP);
 const max=useSubscription(combatant.MaxHP);
 const temp=useSubscription(combatant.TemporaryHP);
 return <>
 <button type="button" className="v2-health-trigger c-sheet-health" title="Dégâts ou soins" aria-label={`Modifier les PV de ${combatant.DisplayName()}`} onClick={event=>{
 event.stopPropagation();
 const target=tracker.CombatantViewModels().find(vm=>vm.Combatant===combatant);
 if(target)tracker.CombatantCommander.ApplyDamageTargeted(target);
 }}><small>PV</small><strong>{hp ?? "—"}/{max ?? "—"}</strong></button>
 {temp>0&&<small className="v2-temp-hp">+{temp} temporaires</small>}</>;
}
