import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
import { CombatantSheetContext } from "../CardenveilRules/SheetContext";
import { EventLogContext } from "../Widgets/EventLogContext";
import { AtelierWidget, loadAtelier } from "./AtelierWidget";
import { CompactEquipment } from "./CompactEquipment";
import { StructuredData } from "./StructuredData";
import { probablyUniqueString } from "../../common/Toolbox";

export function GiveItemTool({
  creature,
  onChange
}: {
  creature: CardenveilCreature;
  onChange: (next: CardenveilCreature) => void;
}) {
  const [open, setOpen] = React.useState(false),
    [message, setMessage] = React.useState("");
  const combatant = React.useContext(CombatantSheetContext),
    log = React.useContext(EventLogContext);
  const source: any = creature.npcDefinition || creature.sourceCharacter || {};
  async function give(payload: any) {
    setOpen(false);
    if (!payload) return;
    try {
      const api = await loadAtelier();
      const current = combatant?.StatBlock().Cardenveil || creature;
      const key = current.npcDefinition ? "npcDefinition" : "sourceCharacter";
      const next = api.giveItem(current[key] || {}, payload);
      if (payload.isWeapon)
        next.weapons[0] = { ...next.weapons[0], id: probablyUniqueString() };
      const restore=combatant?.Encounter?.checkpoint?.();
      onChange({ ...current, [key]: next });
      const name = payload.draft?.nom || payload.draft?.name || payload.name;
      setMessage(`${name} attribué à ${current.identity.name}.`);
      log?.(`${current.identity.name} reçoit ${name}.`,restore);

    } catch (error) {
      setMessage(`Attribution impossible : ${error.message}`);
    }
  }
  return (
    <details className="c-give-item">
      <summary>Sac</summary>
      <button
        type="button"
        disabled={!onChange}
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
      >
        Donner un objet ou une arme
      </button>
      <CompactEquipment source={source} bag />
      {message && <p role="status">{message}</p>}
      {open && (
        <AtelierWidget
          kind="item"
          model={{
            hiddenFields: ["deflexion"],
            stats: Object.fromEntries(
              Object.entries(creature.stats).map(([key, value]) => [
                key,
                value.score
              ])
            ),
            onPick: give
          }}
          fallback={
            <button type="button" onClick={() => setOpen(false)}>
              Fermer le chargement
            </button>
          }
        />
      )}
    </details>
  );
}
