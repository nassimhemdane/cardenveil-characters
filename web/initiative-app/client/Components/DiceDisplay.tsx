import { initiativeUi, updateInitiativeUi } from "./InitiativeUi";
import * as React from "react";
import { AtelierWidget, loadAtelier } from "./AtelierWidget";
export interface DisplayedRoll {
  reroll?: () => void;
  components?: Array<{ label: string; total: number }>;
  label: string;
  formula: string;
  rolls: number[];
  diceTypes: number[];
  total: number;
  actor?: string;
  category?: string;
  unit?: string;
  discarded?: number[];
  breakdown?: string[];
  miss?: boolean;
  critical?: boolean;
  keptCount?: number;
}
export const DiceDisplayContext = React.createContext({
  show: (_roll: DisplayedRoll) => {},
  results: [] as DisplayedRoll[]
});
export const publishRollResult = (result: DisplayedRoll) =>
  window.dispatchEvent(
    new CustomEvent("cardenveil-roll-result", { detail: result })
  );
export let lastNumericRoll:number;
export let lastDamageSource = "";
export function DiceDisplayProvider({
  children
}: {
  children: React.ReactNode;
}) {
  const [results, setResults] = React.useState<DisplayedRoll[]>([]);
  const show = React.useCallback((next: DisplayedRoll) => {
    if(next.unit === "DÉGÂTS" && Number.isFinite(next.total)){
      lastNumericRoll = Math.floor(next.total);
      lastDamageSource = [next.actor,next.label].filter(Boolean).join(" · ");
    }
    if(window.innerWidth<=800)document.body.classList.add("cv-mobile-roll");
    if(!initiativeUi().diceOpen)updateInitiativeUi({diceOpen:true});
    setResults(previous => [next, ...previous].slice(0, 100));
    const ui = initiativeUi();
    const family = /parade/i.test(next.label)
      ? "guard"
      : next.miss
      ? "wind"
      : next.unit === "DÉGÂTS" || next.category
      ? next.critical
        ? "heavy"
        : "slash"
      : null;
    if (ui.sound && family)
      loadAtelier()
        .then(api => api.sound(family, ui.volume))
        .catch(() => {});
  }, []);
  React.useEffect(()=>{
    const clear=()=>setResults([]);
    window.addEventListener("initiative-clear-roll",clear);
    return ()=>window.removeEventListener("initiative-clear-roll",clear);
  },[]);
  React.useEffect(() => {
    const receive = (event: CustomEvent<DisplayedRoll>) => show(event.detail);
    window.addEventListener("cardenveil-roll-result", receive as EventListener);
    return () =>
      window.removeEventListener(
        "cardenveil-roll-result",
        receive as EventListener
      );
  }, [show]);
  return (
    <DiceDisplayContext.Provider value={{ show, results }}>
      {children}
    </DiceDisplayContext.Provider>
  );
}
export function CentralRollResults({ animate = false }: { animate?: boolean }) {
  const { results } = React.useContext(DiceDisplayContext);
  const [history, setHistory] = React.useState(false);
  return (
    <section
      className="c-central-rolls"
      aria-label="Journal des jets"
      aria-live="polite"
    >
      <header>
        <span>DERNIER JET</span>
        <button
          type="button"
          aria-expanded={history}
          onClick={() => setHistory(!history)}
        >
          Historique{results.length ? ` · ${results.length}` : ""}
        </button>
      </header>
      {results.length ? (
        <AtelierWidget
          kind="result"
          model={{ result: results[0], animate }}
          fallback={
            <p>
              {results[0].label} · <strong>{results[0].total}</strong>
            </p>
          }
        />
      ) : (
        <p className="c-roll-empty">Les résultats des jets apparaîtront ici.</p>
      )}
      {history && (
        <div className="c-roll-history">
          {results.slice(1).map((result, index) => (
            <details key={index}>
              <summary>
                {result.actor} {result.label} · {result.total}
              </summary>
              <AtelierWidget
                kind="result"
                model={{ result, compact: true }}
                fallback={
                  <p>
                    {result.formula} · {result.rolls.join(" · ")}
                  </p>
                }
              />
            </details>
          ))}
          {results.length < 2 && <p>Aucun jet précédent.</p>}
        </div>
      )}
    </section>
  );
}
