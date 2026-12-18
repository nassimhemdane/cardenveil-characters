import * as React from "react";
import { Combatant } from "../Combatant/Combatant";
import { useSubscription } from "../Combatant/linkComponentToObservables";
export type Banner = {
  id: string;
  color: string;
  placedRound: number;
  anchorRound: number | null;
  completed?: boolean;
  skipCurrent?: boolean;
};
export function advanceBanners(marks: Banner[], round: number, inTurn = true) {
  const current=Math.max(1,round);
  return marks.map(mark=>{
    if(mark.completed)return mark;
    if(inTurn && !mark.skipCurrent && mark.anchorRound==null)return {...mark,anchorRound:current};
    if(!inTurn && mark.skipCurrent)return {...mark,skipCurrent:false};
    if(!inTurn && mark.anchorRound!=null)return {...mark,completed:true};
    return mark;
  }).filter(mark=>!mark.completed || current<=mark.placedRound);
}
const key = (id: string) => `cardenveil-initiative-banners:${id}`;
export function CombatantBanners({ combatant }: { combatant: Combatant }) {
  const [marks, setMarks] = React.useState<Banner[]>(() => {
      try {
        return JSON.parse(localStorage.getItem(key(combatant.Id)) || "[]");
      } catch {
        return [];
      }
    }),
    [open, setOpen] = React.useState(false);
  const active = useSubscription(
      combatant.Encounter.EncounterFlow.ActiveCombatant
    ),
    round = useSubscription(
      combatant.Encounter.EncounterFlow.CombatTimer.ElapsedRounds
    );
  function save(value: Banner[]) {
    setMarks(value);
    try {
      localStorage.setItem(key(combatant.Id), JSON.stringify(value));
    } catch {}
  }
  React.useEffect(()=>{
    const reload=()=>setMarks(JSON.parse(localStorage.getItem(key(combatant.Id))||"[]"));
    window.addEventListener("initiative-marks-restored",reload);
    return ()=>window.removeEventListener("initiative-marks-restored",reload);
  },[combatant.Id]);
  const inTurn = combatant.Encounter.EncounterFlow.sameTurn(active,combatant);
  React.useEffect(() => {
    const next=advanceBanners(marks,round,inTurn);
    if(JSON.stringify(next)!==JSON.stringify(marks))save(next);
  },[inTurn,round]);
  return (
    <span className="v2-banners" onClick={event => event.stopPropagation()}>
      {marks.map(mark => (
        <button
          type="button"
          className="v2-banner"
          key={mark.id}
          aria-label={`Retirer le repère ${mark.color}`}
          title={`Repère posé au round ${mark.placedRound} · retirer`} style={{ color: mark.color }}
          onClick={() => save(marks.filter(item => item.id !== mark.id))}
        />
      ))}
      <button
        type="button"
        className="v2-mark-toggle"
        aria-label={`Repères de ${combatant.DisplayName()}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <i className="fas fa-palette" aria-hidden="true"/>
      </button>
      {open && (
        <MarkPalette close={() => setOpen(false)} choose={color => {
          save([...marks, {
            id: Date.now() + "-" + marks.length,
            color,
            placedRound: Math.max(1, round),
            anchorRound: null, skipCurrent: inTurn
          }]);
          setOpen(false);
        }} />
      )}
    </span>
  );
}

export function MarkPalette({close, choose, reset}: {
  close: () => void;
  choose: (color: string) => void;
  reset?: () => void;
}) {
  const panel = React.useRef<HTMLSpanElement>(null);
  React.useLayoutEffect(() => {
    const node = panel.current;
    const trigger = node.previousElementSibling as HTMLElement;
    // Keep the palette above scrolling rows and the dice panel.
    node.setAttribute("popover", "manual");
    (node as HTMLElement & {showPopover?: () => void}).showPopover?.();
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      node.style.left = Math.max(4, Math.min(rect.left - 32, innerWidth - node.offsetWidth - 4)) + "px";
      node.style.top = Math.max(4, rect.bottom + node.offsetHeight + 6 < innerHeight ?
        rect.bottom + 3 : rect.top - node.offsetHeight - 3) + "px";
    };
    const outside = (event: PointerEvent) => {
      if (!node.contains(event.target as Node) && !trigger.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { close(); trigger.focus(); }
    };
    position();
    window.addEventListener("scroll",position,true);
    window.addEventListener("resize",position);
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return () => {
      window.removeEventListener("scroll",position,true);
      window.removeEventListener("resize",position);
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",escape);
    };
  },[close]);
  return <span ref={panel} className="v2-mark-palette" onClick={event => event.stopPropagation()}>
    {["#b04b58", "#637fae", "#c49b4f", "#568366", "#8b68ae","#e93535","#ff8533","#f1cf26","#88bb34","#00a886","#10bace","#1667cc","#3831a4","#b43bc7","#f275ac","#964e31","#15191e","#87939e","#ffffff"].map(color =>
      <button type="button" key={color} style={{ backgroundColor: color }}
        aria-label={`Ajouter le repère ${color}`} onClick={() => choose(color)} />
    )}
    {reset && <button type="button" aria-label="Retirer la couleur" onClick={reset}>×</button>}
  </span>;
}
