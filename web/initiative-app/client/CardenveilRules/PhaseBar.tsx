import * as React from "react";
import { Encounter } from "../Encounter/Encounter";
import { useSubscription } from "../Combatant/linkComponentToObservables";

export function CardenveilPhaseBar({ encounter }: { encounter: Encounter }) {
  const combatants = useSubscription(encounter.Combatants);
  const phase = useSubscription(encounter.EncounterFlow.CardenveilPhase);
  const round = useSubscription(encounter.EncounterFlow.CombatTimer.ElapsedRounds);
  const canUndo = useSubscription(encounter.CanUndo);
  const canRedo = useSubscription(encounter.CanRedo);
  const actedIds = useSubscription(encounter.EncounterFlow.CardenveilActedCombatantIds);
  const isCardenveil = combatants.some(combatant => !!combatant.StatBlock().Cardenveil);
  if (!isCardenveil && !canUndo && !canRedo) return null;
  return <div className="c-cardenveil-phasebar">
    <strong>Round {Math.max(1, round)}</strong>
    <span className={`phase phase--${phase}`}>{phase === "gm" ? "Phase MJ" : "Phase joueurs"}</span>
    <span>{phase === "gm" ? "Les initiatives PNJ sont résolues; les PJ restent à la fin." : "Les joueurs choisissent leur ordre d’action."}</span>
    <span>Ayant agi : {actedIds.length} / {combatants.length}</span>
    <button type="button" onClick={encounter.Undo} disabled={!canUndo} title="Ctrl+Z">Annuler</button>
    <button type="button" onClick={encounter.Redo} disabled={!canRedo} title="Ctrl+Y">Rétablir</button>
    <button type="button" onClick={encounter.EncounterFlow.PreviousTurn}>Phase précédente</button>
    <button type="button" onClick={() => encounter.EncounterFlow.NextCardenveilPhase()}>Phase suivante</button>
  </div>;
}
