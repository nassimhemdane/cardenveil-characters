import * as React from "react";
import { Combatant } from "../Combatant/Combatant";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { DefaultCardenveilPlayerViewVisibility } from "../../common/CardenveilCreature";

export function EncounterRolePanel({ combatant }: { combatant: Combatant }) {
  const role = useSubscription(combatant.CardenveilRole);
  const position = useSubscription(combatant.NarrativePosition);
  const hidden = useSubscription(combatant.Hidden);
  const phase = useSubscription(combatant.Encounter.EncounterFlow.CardenveilPhase);
  const flowState = useSubscription(combatant.Encounter.EncounterFlow.State);
  const actedIds = useSubscription(combatant.Encounter.EncounterFlow.CardenveilActedCombatantIds);
  const canActNow = flowState === "active" && phase === "players" &&
    ["pj", "allie"].includes(role) && !actedIds.includes(combatant.Id);
  const block = combatant.StatBlock();
  const creature = block.Cardenveil!;
  const visibility = { ...DefaultCardenveilPlayerViewVisibility(), ...(creature.playerViewVisibility || {}) };
  const setVisibility = (name: keyof typeof visibility, value: boolean) => combatant.StatBlock({
    ...block, Cardenveil: { ...creature, playerViewVisibility: { ...visibility, [name]: value } }
  });
  return <section className="c-encounter-role">
    <label>Rôle <select value={role} onChange={event => combatant.CardenveilRole(event.target.value as any)}>
      <option value="pj">PJ</option><option value="allie">Allié</option>
      <option value="ennemi">Ennemi</option><option value="renfort">Renfort</option>
    </select></label>
    <label>Position narrative <input value={position} onChange={event => combatant.NarrativePosition(event.target.value)} /></label>
    <label><input type="checkbox" checked={hidden} onChange={event => combatant.Hidden(event.target.checked)} /> Caché dans la vue joueurs</label>
    <fieldset className="c-encounter-role__visibility"><legend>Visible aux joueurs</legend>
      {(Object.keys(visibility) as Array<keyof typeof visibility>).map(name => <label key={name}>
        <input type="checkbox" checked={visibility[name]} onChange={event => setVisibility(name, event.target.checked)} />
        {{ name: "Nom", hp: "PV", stats: "Caractéristiques", abilities: "Capacités", effects: "Effets" }[name]}
      </label>)}
    </fieldset>
    {canActNow && <button type="button" onClick={() =>
      combatant.Encounter.EncounterFlow.ActivateCardenveilCombatant(combatant)}>Agir maintenant</button>}
  </section>;
}
