import * as React from "react";
import ReactMarkdown from "react-markdown";
import { TrackerViewModel } from "../TrackerViewModel";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { useInitiativeUi } from "./InitiativeUi";
import { DiceDisplayContext, CentralRollResults } from "./DiceDisplay";
import { loadAtelier } from "./AtelierWidget";
import { Dice } from "../Rules/Dice";
export function CombatControls({ tracker }: { tracker: TrackerViewModel }) {
  const phase = useSubscription(
      tracker.Encounter.EncounterFlow.CardenveilPhase
    ),
    round = useSubscription(
      tracker.Encounter.EncounterFlow.CombatTimer.ElapsedRounds
    ),
    state = useSubscription(tracker.Encounter.EncounterFlow.State);
  const [ui, update] = useInitiativeUi();
  const flow = tracker.Encounter.EncounterFlow;
  const advance = async (phaseOnly=false) => {
    const restore=tracker.Encounter.checkpoint();
    if(phaseOnly)flow.NextCardenveilPhase();
    else if(state==="active")await flow.NextTurn(async()=>{});
    else flow.StartEncounter();
    tracker.EventLog.AddEvent(`R${flow.CombatTimer.ElapsedRounds()} · ${flow.CardenveilPhase()==="gm"?"MJ":"Joueurs"} · ${flow.ActiveCombatant()?.DisplayName() || "—"}`,restore);
  };
  return (
    <div className="v2-combat-controls">
      <button
        type="button"
        className="v2-primary"
        onClick={()=>advance()}
      >
        {state === "active" ? "Tour suivant ›" : "Démarrer"}
      </button>
      <strong>
        Round {Math.max(1, round)} · Phase {phase === "gm" ? "MJ" : "Joueurs"}
      </strong>
      {state==="inactive" && <button type="button" onClick={()=>{
        const restore=tracker.Encounter.checkpoint();
        flow.RerollNpcs();
        tracker.EventLog.AddEvent("Initiatives PNJ relancées", restore);
      }}>Relancer PNJ</button>}
      <span />
      <button
        type="button"
        aria-label="Phase suivante"
        onClick={()=>advance(true)}
      >
        Phase ›
      </button>
      <button
        type="button"
        aria-pressed={ui.diceOpen}
        onClick={() => update({ diceOpen: !ui.diceOpen })}
      >
        Dés
      </button>
      <button
        type="button"
        aria-pressed={ui.journalOpen}
        onClick={() => update({ journalOpen: !ui.journalOpen })}
      >
        Journal
      </button>
    </div>
  );
}
export function CombatSurfaces({ tracker }: { tracker: TrackerViewModel }) {
  const [ui, update] = useInitiativeUi(),
    events = useSubscription(tracker.EventLog.Events),
    { results, show } = React.useContext(DiceDisplayContext);
  React.useEffect(() => {
    const receive = (event: CustomEvent) => {
      tracker.EventLog.AddEvent(event.detail.message);
      if (ui.sound)
        loadAtelier()
          .then(api => api.sound(event.detail.sound, ui.volume))
          .catch(() => {});
    };
    window.addEventListener(
      "cardenveil-health-event",
      receive as EventListener
    );
    return () =>
      window.removeEventListener(
        "cardenveil-health-event",
        receive as EventListener
      );
  }, [ui.sound, ui.volume, tracker]);
  const [sides, setSides] = React.useState(6),
    [count, setCount] = React.useState(1),
    [addition, setAddition] = React.useState(0);
  const drag = React.useRef<{ y: number; height: number }>(null);
  function free() {
    const formula = `${count}d${sides}${addition >= 0 ? "+" : ""}${addition}`,
      result = Dice.RollDiceExpression(formula);
    show({
      label: "Jet libre",
      formula,
      rolls: result.Rolls,
      diceTypes: result.Rolls.map(() => sides),
      total: result.Total
    });
    tracker.EventLog.AddEvent(`Jet libre · ${formula} : **${result.Total}**.`);
  }
  return (
    <div className="c-central-bottom v2-surfaces">
      {ui.diceOpen && (
        <section className="v2-dice-area" aria-label="Aire de dés">
          <header>
            <small>AIRE DE DÉS</small>
            <button type="button" className="cv-return" onClick={()=>document.body.classList.remove("cv-mobile-roll")}>Retour à la fiche</button>
            {results[0]?.reroll && (
              <button type="button" onClick={results[0].reroll}>Relancer</button>
            )}
            <span />
            <button
              type="button"
              aria-pressed={ui.animations}
              onClick={() => update({ animations: !ui.animations })}
            >
              Animation {ui.animations ? "✓" : "×"}
            </button>
            <button
              type="button"
              aria-pressed={ui.sound}
              onClick={() => update({ sound: !ui.sound })}
            >
              Son {ui.sound ? "✓" : "×"}
            </button>
            <button
              type="button"
              aria-label="Fermer l’aire de dés"
              onClick={() => {document.body.classList.remove("cv-mobile-roll");window.dispatchEvent(new Event("initiative-clear-roll"));update({diceOpen:false});}}
            >
              ×
            </button>
          </header>
          <CentralRollResults animate={ui.animations} />
          <form
            className="v2-free-roll"
            onSubmit={event => {
              event.preventDefault();
              free();
            }}
          >
            <small>JET LIBRE</small>
            <select
              aria-label="Type de dé"
              value={sides}
              onChange={event => setSides(Number(event.target.value))}
            >
              {[4, 6, 8, 10, 12, 20, 100].map(value => (
                <option key={value} value={value}>
                  d{value}
                </option>
              ))}
            </select>
            <span>×</span>
            <input
              aria-label="Nombre de dés"
              type="number"
              min="1"
              max="100"
              value={count}
              onChange={event =>
                setCount(
                  Math.max(1, Math.min(100, Number(event.target.value) || 1))
                )
              }
            />
            <span>+</span>
            <input
              aria-label="Addition fixe"
              type="number"
              value={addition}
              onChange={event => setAddition(Number(event.target.value) || 0)}
            />
            <button type="submit" className="v2-primary">
              Lancer
            </button>
          </form>
        </section>
      )}
      {ui.journalOpen && (
        <section className="v2-journal" aria-label="Journal de combat">
          <div
            className="v2-journal-grip"
            role="separator"
            aria-label="Hauteur du journal"
            aria-orientation="horizontal"
            tabIndex={0}
            onKeyDown={event => {
              if (["ArrowUp", "ArrowDown"].includes(event.key)) {
                event.preventDefault();
                update({
                  journalHeight: Math.max(
                    32,
                    Math.min(
                      280,
                      ui.journalHeight + (event.key === "ArrowUp" ? 16 : -16)
                    )
                  ),
                  journalExpanded: true
                });
              }
            }}
            onPointerDown={event => {
              drag.current = { y: event.clientY, height: ui.journalHeight };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              if (drag.current)
                update({
                  journalExpanded: true,
                  journalHeight: Math.max(
                    32,
                    Math.min(
                      280,
                      drag.current.height + drag.current.y - event.clientY
                    )
                  )
                });
            }}
            onPointerUp={() => (drag.current = null)}
          />
          <header>
            <button
              type="button"
              aria-expanded={ui.journalExpanded}
              onClick={() => update({ journalExpanded: !ui.journalExpanded })}
            >
              {ui.journalExpanded ? "⌃" : "⌄"} JOURNAL DE COMBAT
            </button>
            <span />
            <button type="button" disabled={!events.length} onClick={tracker.EventLog.UndoLast} title="Annuler la dernière opération">Précédent</button>
            <button
              type="button"
              aria-label="Fermer le journal"
              onClick={() => update({ journalOpen: false })}
            >
              ×
            </button>
          </header>
          {!ui.journalExpanded && events.length>0 && <div className="cv-last">{events[0].replace(/\*/g,"")}</div>}
          {ui.journalExpanded && (
            <ol style={{ maxHeight: ui.journalHeight }}>
              {events.map((event, index) => (
                <li key={index}>
                  <ReactMarkdown>{event}</ReactMarkdown>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {!ui.journalOpen && events.length>0 && <button type="button" className="cv-last" onClick={()=>update({journalOpen:true})}>{events[0].replace(/\*/g,"")}</button>}
      <AtelierHand limit={ui.handLimit}/>
    </div>
  );
}

function AtelierHand({limit}:{limit:number}){
  const frame=React.useRef<HTMLIFrameElement>(null);
  function postLimit(){frame.current?.contentWindow?.postMessage({type:"initiative-limit",limit},location.origin);}
  React.useEffect(postLimit,[limit]);
  const [paid,setPaid]=React.useState("");
  const [height,setHeight]=React.useState(58);
  React.useEffect(()=>{
    function receive(event:MessageEvent){
      if(event.origin!==location.origin||event.source!==frame.current?.contentWindow)return;
      if(event.data?.type==="initiative-paid"){setPaid(event.data.message);window.setTimeout(()=>setPaid(""),3500);return;}
      if(event.data?.type!=="atelier-hand-height"||!Number.isFinite(event.data.height))return;
      setHeight(Math.max(42,Math.min(420,event.data.height+2)));
    }
    window.addEventListener("message",receive);
    return ()=>window.removeEventListener("message",receive);
  },[]);
  return <>{paid && <small role="status" className="cv-receipt">{paid}</small>}<iframe onLoad={postLimit} ref={frame} className="initiative-hand" style={{height}} title="Main de cartes de l’atelier" src="/atelier/?cardsOnly=1"/></>;
}
