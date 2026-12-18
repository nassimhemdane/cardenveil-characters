import * as React from "react";
export const initialUi = {
  animations: true,
  sound: false,
  volume: 0.35,
  armor: true,
  independentDb: true,
  groupMinions: true,
  diceOpen: true,
  journalOpen: true,
  journalExpanded: true,
  journalHeight: 110,
  handLimit: 6,
  cardsOpen: false
};
type Ui = typeof initialUi;
let state: Ui;
function read() {
  if (state) return state;
  try {
    state = {
      ...initialUi,
      ...JSON.parse(localStorage.getItem("cardenveil-initiative-v2-ui") || "{}")
    };
  } catch {
    state = { ...initialUi };
  }
  return state;
}
const listeners = new Set<() => void>();
export function updateInitiativeUi(patch: Partial<Ui>) {
  state = { ...read(), ...patch };
  try {
    localStorage.setItem("cardenveil-initiative-v2-ui", JSON.stringify(state));
  } catch {}
  listeners.forEach(listener => listener());
}
export function initiativeUi() {
  return read();
}
export function useInitiativeUi() {
  const [value, setValue] = React.useState(read);
  React.useEffect(() => {
    const listener = () => setValue({ ...read() });
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return [value, updateInitiativeUi] as const;
}
export function InitiativeOptions() {
  const [ui, update] = useInitiativeUi();
  return (
    <fieldset className="v2-options">
      <legend>Initiative · interface MJ</legend>
      {[
        ["animations", "Jets animés"],
        ["sound", "Bruitages"],
        ["armor", "Armure automatique"],
        ["independentDb", "Un jet par DB"],
        ["groupMinions", "Regrouper les Minions"]
      ].map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={!!ui[key]}
            onChange={event => update({ [key]: event.target.checked })}
          />
          {label}
        </label>
      ))}
      <label>Limite de main MJ
        <input type="number" min="1" max="52" value={ui.handLimit}
          onChange={event=>update({handLimit:Math.min(52,Math.max(1,Math.trunc(Number(event.target.value)||1)))})}/>
      </label>
      <label>
        Volume
        <input
          aria-label="Volume des bruitages"
          type="range"
          min="0"
          max="1"
          step=".05"
          value={ui.volume}
          onChange={event => update({ volume: Number(event.target.value) })}
        />
      </label>
    </fieldset>
  );
}
