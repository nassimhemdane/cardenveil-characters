import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { SelectedCombatants } from "./SelectedCombatants";
import { useVerticalResizerDrop } from "./VerticalResizer";

export function RightColumn(props: {
  tracker: TrackerViewModel;
  columnWidth: number;
}) {
  return (
    <div
      className="right-column"
      style={{ "--sheet-width": `${Math.max(360,Math.min(720,props.columnWidth))}px` } as React.CSSProperties}
      ref={useVerticalResizerDrop()}
    >
      <SelectedCombatants
        combatantCommander={props.tracker.CombatantCommander}
      />
    </div>
  );
}
