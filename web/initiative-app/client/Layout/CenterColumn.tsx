import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { StatBlockEditor } from "../StatBlockEditor/StatBlockEditor";
import { SpellEditor } from "../StatBlockEditor/SpellEditor";
import { PendingPrompts } from "../Prompts/PendingPrompts";
import { CombatFooter } from "../CombatFooter/CombatFooter";
import { InitiativeListHost } from "../InitiativeList/InitiativeListHost";
import { useVerticalResizerDrop } from "./VerticalResizer";
import { centerColumnView } from "./centerColumnView";
import { BannerHost } from "./BannerHost";
import { NpcEncounterPanel } from "../Components/NpcEncounterPanel";
import { CombatSurfaces, CombatControls } from "../Components/CombatSurfaces";
import { CentralRollResults } from "../Components/DiceDisplay";
import { AtelierCharacters } from "../Components/AtelierCharacters";

export function CenterColumn(props: {
  tracker: TrackerViewModel;
}): JSX.Element {
  const statblockEditorProps = useSubscription(
    props.tracker.StatBlockEditorProps
  );
  const spellEditorProps = useSubscription(props.tracker.SpellEditorProps);
  const prompts = useSubscription(props.tracker.PromptQueue.GetPrompts);
  const centerColumn = centerColumnView(statblockEditorProps, spellEditorProps);

  return (
    <div className="center-column" ref={useVerticalResizerDrop()}>
      <div className="c-center-workspace">
        {centerColumn === "statblockeditor" && (
          <StatBlockEditor {...statblockEditorProps} />
        )}
        {centerColumn === "spelleditor" && (
          <SpellEditor {...spellEditorProps} />
        )}
        {centerColumn === "combat" && (
          <>
            <div className="c-combat-heading">
              <h1>Combattants</h1>
              <button
                type="button"
                onClick={() =>
                  props.tracker.LibrariesVisible(
                    !props.tracker.LibrariesVisible()
                  )
                }
              >
                Ajouter des combattants
              </button>
            </div>
            <InitiativeListHost tracker={props.tracker} />
            <CombatControls tracker={props.tracker} />

            <PendingPrompts
              promptsAndIds={prompts}
              removePrompt={props.tracker.PromptQueue.Remove}
            />
          </>
        )}
      </div>
      <CombatSurfaces tracker={props.tracker} />
      <BannerHost />
    </div>
  );
}
