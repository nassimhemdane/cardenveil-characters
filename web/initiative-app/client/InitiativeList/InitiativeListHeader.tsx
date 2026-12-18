import Tippy from "@tippyjs/react";
import * as React from "react";
import { SettingsContext } from "../Settings/SettingsContext";

export function InitiativeListHeader(props: { encounterActive: boolean }) {
  const encounterStateIcon = props.encounterActive ? "fa-play" : "fa-pause";
  const encounterStateTip = props.encounterActive
    ? "Encounter Active"
    : "Encounter Inactive";

  const settings = React.useContext(SettingsContext);

  return (
    <thead className="combatant--header">
      <tr>
        <th className="combatant__left-gutter" />
        <th className="combatant__initiative">
          <span className="v2-column-label">INIT.</span>
          <span className="screen-reader-only">Initiative Score</span>
          <div aria-hidden="true">
            <Tippy content={encounterStateTip}>
              <span
                data-testid="encounter-state-icon"
                className={"fas " + encounterStateIcon}
              ></span>
            </Tippy>
          </div>
        </th>

        <th className="combatant__image" aria-hidden="true"></th>

        <th className="combatant__name" align="left">
          Combattant
        </th>

        <th className="combatant__hp">
          <span className="v2-column-label">PV</span>
          <span className="screen-reader-only">Health</span>
          <span
            className="fas fa-heart"
            title="Health"
            aria-hidden="true"
          ></span>
        </th>

        <th className="combatant__ac">
          <span className="v2-column-label">ARM.</span>
          <span className="screen-reader-only">Armure</span>
          <span
            className="fas fa-shield-alt"
            title="Armure"
            aria-hidden="true"
          ></span>
        </th>

        {settings.StatBlock.CustomFields.filter(f => f.showInEncounterView).map(
          (field, index) => (
            <th
              key={index}
              className="combatant__custom-field"
              style={{
                width: field.combatantRowWidth
                  ? field.combatantRowWidth + "px"
                  : "20px"
              }}
            >
              {field.combatantRowHeader || field.name}
            </th>
          )
        )}

        <th align="right">
          <span className="screen-reader-only">Tags and commands</span>
        </th>
      </tr>
    </thead>
  );
}
