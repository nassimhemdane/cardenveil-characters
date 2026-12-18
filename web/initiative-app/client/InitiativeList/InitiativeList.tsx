import { useInitiativeUi } from "../Components/InitiativeUi";
import { InitiativeTrackerContext } from "../Components/InitiativeTrackerContext";
import { CommandContext } from "./CommandContext";
import { CombatantPortrait } from "../Components/CombatantPortrait";
import { CompactHealth } from "../Components/CompactHealth";
import { CombatantBanners } from "../Components/CombatantBanners";
import * as React from "react";
import { SettingsContext } from "../Settings/SettingsContext";

import { CombatantState } from "../../common/CombatantState";
import { EncounterState } from "../../common/EncounterState";
import { CombatantRow } from "./CombatantRow";
import { InitiativeListHeader } from "./InitiativeListHeader";
import { RestoreCombatants } from "./RestoreCombatants";

export function InitiativeList(props: {
  encounterState: EncounterState<CombatantState>;
  selectedCombatantIds: string[];
  combatantCountsByName: { [name: string]: number };
}) {
  const encounterState = props.encounterState;
  const settings = React.useContext(SettingsContext);
  const [ui] = useInitiativeUi(),
    tracker = React.useContext(InitiativeTrackerContext),
    command = React.useContext(CommandContext);
  const groups = groupCombatants(
    encounterState.Combatants,
    ui.groupMinions && !!tracker
  );

  return (
    <div className="initiative-list">
      <h2>Combatants by Initiative</h2>
      <table className="combatants">
        <InitiativeListHeader
          encounterActive={encounterState.ActiveCombatantId != null}
        />
        <tbody>
          {groups.map((group, index) => {
            const combatantState = group.members[0];
            if (group.members.length > 1 && tracker)
              return (
                <tr key={group.id} className={"v2-minion-group" + (group.members.some(m=>m.Id===encounterState.ActiveCombatantId)?" active":"")}>
                  <td
                    colSpan={
                      7 +
                      settings.StatBlock.CustomFields.filter(
                        field => field.showInEncounterView
                      ).length
                    }
                  >
                    <div>
                      <b>{group.initiative}</b>
                      <small>Minions · {group.members.length}</small>
                      {group.members.map(member => {
                        const model = tracker.Encounter.Combatants().find(
                          item => item.Id === member.Id
                        );
                        return (
                          <div
                            key={member.Id} data-down={member.CurrentHP != null && member.CurrentHP<=0}
                            className={
                              props.selectedCombatantIds.includes(member.Id)
                                ? "selected"
                                : ""
                            }
                          >
                            <button
                              type="button"
                              aria-label={`Sélectionner ${
                                member.StatBlock.Name
                              } ${member.IndexLabel || ""}`}
                              onClick={event =>
                                command.SelectCombatant(
                                  member.Id,
                                  event.ctrlKey || event.metaKey
                                )
                              }
                            >
                              <CombatantPortrait
                                creature={member.StatBlock.Cardenveil}
                                image={member.StatBlock.ImageURL}
                              />
                            </button>
                            {model && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Activer le tour de ${model.DisplayName()}`}
                                  onClick={() =>
                                    tracker.Encounter.EncounterFlow.ActivateCardenveilCombatant(
                                      model
                                    )
                                  }
                                >
                                  ▷
                                </button>
                                <CompactHealth combatant={model} />
                                <CombatantBanners combatant={model} />
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            const siblingCount =
              props.combatantCountsByName[combatantState.StatBlock.Name] || 1;

            return (
              <CombatantRow
                key={combatantState.Id}
                combatantState={combatantState}
                isActive={encounterState.ActiveCombatantId == combatantState.Id}
                isSelected={props.selectedCombatantIds.some(
                  id => id == combatantState.Id
                )}
                // Show index labels if the encounter has ever had more than one
                // creature with this name.
                showIndexLabel={siblingCount > 1}
                initiativeIndex={index}
              />
            );
          })}
        </tbody>
      </table>
      <RestoreCombatants />
    </div>
  );
}

export function groupCombatants(states: CombatantState[], enabled: boolean) {
  const groups: Array<{
    id: string;
    members: CombatantState[];
    initiative: number;
  }> = [];
  states.forEach(state => {
    const npc = state.StatBlock.Cardenveil?.npcDefinition;
    const id =
      enabled && npc?.identity?.tier === 1
        ? (["pj","allie"].includes(state.CardenveilRole)?"players:":"gm:")+String(
            state.StatBlock.Cardenveil.npcGroupId ||
              npc.id ||
              state.StatBlock.Id
          )
        : state.Id;
    let group = groups.find(item => item.id === id);
    if (!group) {
      group = { id, members: [], initiative: 0 };
      groups.push(group);
    }
    group.members.push(state);
    group.initiative =
      group.members.reduce((sum, item) => sum + item.Initiative, 0) /
      group.members.length;
  });
  if (enabled && groups.some(group => group.members.length > 1))
    groups.sort((a, b) => b.initiative - a.initiative);

  return groups;
}
