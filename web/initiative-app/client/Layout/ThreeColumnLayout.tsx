import { InitiativeTrackerContext } from "../Components/InitiativeTrackerContext";
import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { VerticalResizer } from "./VerticalResizer";
import { useStoreBackedState } from "../Utility/useStoreBackedState";
import { CenterColumn } from "./CenterColumn";
import { ToolbarHost } from "./ToolbarHost";
import { LeftColumn } from "./LeftColumn";
import { RightColumn } from "./RightColumn";
import { LegacySynchronousLocalStore } from "../Utility/LegacySynchronousLocalStore";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { DiceDisplayProvider } from "../Components/DiceDisplay";

export function ThreeColumnLayout(props: { tracker: TrackerViewModel }) {
  const hasSelection = useSubscription(
    props.tracker.CombatantCommander.HasSelected
  );
  const librariesVisible = useSubscription(props.tracker.LibrariesVisible);
  const participants = useSubscription(props.tracker.Encounter.Combatants);
  const previousCount = React.useRef(participants.length);
  React.useEffect(() => {
    if (window.innerWidth < 1050 && participants.length > previousCount.current)
      props.tracker.LibrariesVisible(false);
    previousCount.current = participants.length;
  }, [participants.length]);
  React.useEffect(() => {
    if (window.innerWidth < 1050 && hasSelection)
      props.tracker.LibrariesVisible(false);
  }, [hasSelection]);
  const showLeftColumn = librariesVisible;
  const [leftColumnWidth, setLeftColumnWidth] = useStoreBackedState(
    LegacySynchronousLocalStore.User,
    "columnWidth",
    300
  );
  const [rightColumnWidth, setRightColumnWidth] = useStoreBackedState(
    LegacySynchronousLocalStore.User,
    "rightColumnWidth",
    Math.round(window.innerWidth * 0.35)
  );

  return (
    <InitiativeTrackerContext.Provider value={props.tracker}>
      <DiceDisplayProvider>
        <ToolbarHost tracker={props.tracker} />
        {showLeftColumn && (
          <LeftColumn tracker={props.tracker} columnWidth={leftColumnWidth} />
        )}
        {showLeftColumn && (
          <div
            className="c-library-resizer"
            style={{ left: 56 + Math.max(260, Math.min(600, leftColumnWidth)) }}
          >
            <VerticalResizer
              adjustWidth={offset =>
                setLeftColumnWidth(
                  Math.max(240, Math.min(360, leftColumnWidth + offset))
                )
              }
            />
          </div>
        )}
        <CenterColumn tracker={props.tracker} />
        {hasSelection && (
          <VerticalResizer
            adjustWidth={offset =>
              setRightColumnWidth(
                Math.max(360, Math.min(720, rightColumnWidth - offset))
              )
            }
          />
        )}
        {hasSelection && (
          <RightColumn tracker={props.tracker} columnWidth={rightColumnWidth} />
        )}
      </DiceDisplayProvider>
    </InitiativeTrackerContext.Provider>
  );
}
