import { restoreEncounterCreature } from "../CardenveilRules/RestoreEncounterCreature";
import { InitiativeTrackerContext } from "../Components/InitiativeTrackerContext";
import { FreeResources } from "../Components/FreeResources";
import { CompactHealth } from "../Components/CompactHealth";
import { CombatantPortrait } from "../Components/CombatantPortrait";
import * as React from "react";

import { StatBlockComponent } from "../Components/StatBlock";
import { StatBlockHeader } from "../Components/StatBlockHeader";
import { TextEnricherContext } from "../TextEnricher/TextEnricher";
import { CombatantViewModel } from "./CombatantViewModel";
import { useSubscription } from "./linkComponentToObservables";
import { SettingsContext } from "../Settings/SettingsContext";
import { Tag } from "./Tag";
import { useContext } from "react";
import { CombatantSheetContext } from "../CardenveilRules/SheetContext";

interface CombatantDetailsProps {
  combatantViewModel: CombatantViewModel;
  displayMode: "default" | "active" | "status-only";
  key: string;
  onClose?: () => void;
}

export function CombatantDetails(props: CombatantDetailsProps): JSX.Element {
  const tracker = useContext(InitiativeTrackerContext);
  const TextEnricher = useContext(TextEnricherContext);
  const currentHp = useSubscription(props.combatantViewModel.HP);
  const currentHPPercentage = useSubscription(
    props.combatantViewModel.HPPercentage
  );
  const name = useSubscription(props.combatantViewModel.Name);
  const tags = useSubscription(props.combatantViewModel.Combatant.Tags);
  const notes = useSubscription(
    props.combatantViewModel.Combatant.CurrentNotes
  );
  const statBlock = useSubscription(
    props.combatantViewModel.Combatant.StatBlock
  );

  const { DisplayHPBar } = useContext(SettingsContext).TrackerView;
  const [notesOpen, setNotesOpen] = React.useState(false);
  if (!props.combatantViewModel) {
    return null;
  }

  const closeButton = props.onClose && (
    <button type="button" className="c-notes-toggle cv-close-sheet" aria-label="Fermer la fiche" onClick={props.onClose}>
      <i className="fas fa-times" aria-hidden="true" />
    </button>
  );
  const instanceNotes = statBlock.Cardenveil?.identity.gmNotes ?? notes ?? "";
  const renderedNotes = instanceNotes.length
    ? TextEnricher.EnrichText(instanceNotes, undefined)
    : null;

  return (
    <CombatantSheetContext.Provider value={props.combatantViewModel.Combatant}>
      <div className="c-combatant-details">
        {statBlock.Cardenveil ? (
          <div className="cv-sticky"><div className="c-sheet-identity">
            <CombatantPortrait
              creature={statBlock.Cardenveil}
              image={statBlock.ImageURL}
            />
            <div className="c-sheet-name">
              <h2>{name}</h2>
              <small>
                {statBlock.Cardenveil.npcDefinition
                  ? [
                      {
                        1: "Sbire",
                        2: "Mineur",
                        3: "Standard",
                        4: "Majeur",
                        5: "Boss",
                        6: "Calamité"
                      }[statBlock.Cardenveil.npcDefinition.identity?.tier] ||
                        "PNJ",
                      statBlock.Cardenveil.npcDefinition.identity?.niveau !=
                      null
                        ? `Niveau ${statBlock.Cardenveil.npcDefinition.identity.niveau}`
                        : null,
                      statBlock.Cardenveil.npcDefinition.identity?.taille
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : String(
                      (statBlock.Cardenveil.sourceCharacter as any)?.identity
                        ?.race ||
                        statBlock.Type ||
                        "PJ"
                    )}
              </small>
            </div>
            {statBlock.Cardenveil.npcDefinition?.passives?.pioche != null && (
              <span className="v2-draw" title="Pioche">
                ▱ {String(statBlock.Cardenveil.npcDefinition.passives.pioche)}
              </span>
            )}
            <CompactHealth combatant={props.combatantViewModel.Combatant} />
            <button type="button" className="cv-edit" aria-label="Modifier cette instance" title="Modifier cette instance" onClick={()=>{
              const target=props.combatantViewModel.Combatant;
              tracker.EditStatBlock({
                editorTarget:"combatant",
                statBlock:JSON.parse(JSON.stringify(target.StatBlock())),
                onSave: block=>{
                  const restore=target.Encounter.checkpoint();
                  const previous=target.StatBlock().Cardenveil;
                  if (block.Cardenveil && previous) {
                    const definition=block.Cardenveil;
                    block.Cardenveil=restoreEncounterCreature(definition,previous);
                    block.Cardenveil.actionEconomy={...definition.actionEconomy,
                      movementRemaining:previous.actionEconomy.movementRemaining,
                      movementUses:previous.actionEconomy.movementUses};
                    const current=block.Cardenveil.actionEconomy;
                    for(const k of ["action","bonusAction","reaction"]){
                      const spent=(previous.actionEconomy.maximum?.[k]??0)-previous.actionEconomy[k];
                      if (current.maximum?.[k]!=null && spent>=0)current[k]=Math.max(0,current.maximum[k]-spent);
                    }
                  }
                  target.StatBlock(block);
                  tracker.EventLog.AddEvent(`Modification · ${target.DisplayName()}`,restore);
                },
                onDelete:()=>tracker.Encounter.RemoveCombatant(target)
              });
            }}><i className="fas fa-pen"/></button>
            <button
              type="button"
              className="c-notes-toggle"
              aria-expanded={notesOpen}
              onClick={() => setNotesOpen(!notesOpen)}
            >
              Notes
            </button>
            {closeButton}
          </div>
          <FreeResources combatant={props.combatantViewModel.Combatant}/>
          </div>
        ) : (
          <>
            {closeButton}
            <StatBlockHeader
              name={name}
              statBlockName={statBlock.Name}
              source={statBlock.Source}
              type={statBlock.Type}
              imageUrl={statBlock.ImageURL}
            />
            <div className="c-combatant-details__hp">
              <span className="stat-label">Current HP</span>
              <span>
                {currentHp}
                {DisplayHPBar && (
                  <span className="combatant__hp-bar">
                    <span
                      className="combatant__hp-bar--filled"
                      style={renderHPBarStyle(currentHPPercentage)}
                    />
                  </span>
                )}
              </span>
            </div>
          </>
        )}
        {notesOpen && (
          <label className="c-sheet-notes">
            <textarea
              aria-label="Notes du combattant" placeholder="Notes privées…"
              value={instanceNotes}
              onChange={event => {
                const combatant = props.combatantViewModel.Combatant,
                  block = combatant.StatBlock();
                if (block.Cardenveil)
                  combatant.StatBlock({
                    ...block,
                    Cardenveil: {
                      ...block.Cardenveil,
                      identity: {
                        ...block.Cardenveil.identity,
                        gmNotes: event.target.value
                      }
                    }
                  });
                else combatant.CurrentNotes(event.target.value);
              }}
            />

          </label>
        )}
        {tags.length > 0 && (
          <div className="c-combatant-details__tags">
            <span className="stat-label">Tags</span>{" "}
            <span className="stat-value">
              {tags.map((tag, index) => (
                <React.Fragment key={index}>
                  <TagDetails tag={tag} />
                </React.Fragment>
              ))}
            </span>
          </div>
        )}
        {props.displayMode !== "status-only" && (
          <StatBlockComponent
            statBlock={statBlock}
            displayMode={props.displayMode}
            hideName
            onCardenveilChange={creature =>
              props.combatantViewModel.Combatant.StatBlock({
                ...statBlock,
                Cardenveil: creature
              })
            }
          />
        )}
        {!statBlock.Cardenveil && renderedNotes && !notesOpen && (
          <div className="c-combatant-details__notes">{renderedNotes}</div>
        )}
      </div>
    </CombatantSheetContext.Provider>
  );
}

function TagDetails(props: { tag: Tag }) {
  const notExpired = useSubscription(props.tag.NotExpired);
  const durationRemaining = useSubscription(props.tag.DurationRemaining);
  if (!notExpired) {
    return null;
  }
  if (props.tag.HasDuration) {
    return (
      <span className="stat-value__item">
        {props.tag.Text} ({durationRemaining} more rounds)
      </span>
    );
  }

  return <span className="stat-value__item">{props.tag.Text}</span>;
}
function renderHPBarStyle(currentHPPercentage) {
  return { width: currentHPPercentage };
}
