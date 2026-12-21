import { restoreEncounterCreature } from "../CardenveilRules/RestoreEncounterCreature";
import * as React from "react";
import { Combatant } from "./Combatant";
import { useSubscription } from "./linkComponentToObservables";
import { InitiativeTrackerContext } from "../Components/InitiativeTrackerContext";
import { loadAtelier } from "../Components/AtelierWidget";
import { StatBlock } from "../../common/StatBlock";

const stats = {
  force: "Force",
  agilite: "Agilité",
  esprit: "Esprit",
  social: "Social"
};
const defenses = {
  passiveArmor: "armure",
  parade: "parade",
  deflection: "deflexion"
};
const derived = { speed: "mouvement", initiative: "initiative" };
type Field =
  | keyof typeof stats
  | keyof typeof defenses
  | keyof typeof derived
  | "current"
  | "maximum"
  | "temporary";

export function changeInstance(
  block: StatBlock,
  field: Field,
  value: number,
  current: number,
  temporary: number
) {
  const previous = block.Cardenveil;
  const combat = {
    ...previous.combat,
    hp: { ...previous.combat.hp, current, temporary }
  };
  const edits = { ...previous.instanceEdits };
  const creature = {
    ...previous,
    combat,
    stats: { ...previous.stats },
    instanceEdits: edits
  };
  const next = { ...block, Cardenveil: creature };
  const source: any = previous.npcDefinition || previous.sourceCharacter;
  const data = source && { ...source };
  if (previous.npcDefinition) creature.npcDefinition = data;
  else if (source) creature.sourceCharacter = data;
  if (field in stats) {
    creature.stats[field] = { ...previous.stats[field], score: value };
    if (data) data.stats = { ...source.stats, [field]: value };
  } else if (
    field === "current" ||
    field === "maximum" ||
    field === "temporary"
  ) {
    combat.hp[field] = value;
    if (field === "maximum") {
      next.HP = { ...block.HP, Value: value };
      if (current != null) combat.hp.current = Math.min(current, value);
    }
    if (data) {
      data.derived = { ...source.derived, pvMax: combat.hp.maximum };
      if (previous.sourceCharacter)
        Object.assign(data.derived, {
          pvActuels: combat.hp.current,
          pvTemporaires: combat.hp.temporary
        });
    }
  } else {
    combat[field] = value;
    if (field === "passiveArmor") {
      next.AC = { ...block.AC, Value: value };
      edits.armor = value;
    }
    if (field === "initiative") next.InitiativeModifier = value;
    if (field === "speed" && previous.actionEconomy.movementUses > 0) {
      creature.actionEconomy = {
        ...previous.actionEconomy,
        movementRemaining: Math.max(
          0,
          value -
            Math.max(
              0,
              (previous.combat.speed ?? 0) -
                previous.actionEconomy.movementRemaining
            )
        )
      };
    }
    if (data) {
      const section = field in defenses ? "defense" : "derived";
      const key = defenses[field] || derived[field];
      data[section] = { ...source[section], [key]: value };
      if (
        previous.sourceCharacter &&
        ["parade", "initiative", "mouvement"].includes(key)
      ) {
        data.derived = {
          ...data.derived,
          overrides: { ...data.derived?.overrides, [key]: value }
        };
      }
      if (field === "deflection" && previous.npcDefinition) {
        data.equipment = {
          ...data.equipment,
          armure: { ...data.equipment?.armure, deflexion: value }
        };
      }
    }
  }
  return next;
}

// The full editor changes a copy. Merge it with the live encounter without
// restoring HP or actions that were spent while the editor was open.
export function saveFullInstance(
  actor: Combatant,
  block: StatBlock,
  initial: StatBlock
) {
  const previous = actor.StatBlock().Cardenveil;
  const definition = block.Cardenveil;
  if (!definition || !previous) return;
  const next = restoreEncounterCreature(definition, previous);
  next.instanceEdits = { ...previous.instanceEdits };
  next.actionEconomy = {
    ...definition.actionEconomy,
    movementRemaining: previous.actionEconomy.movementRemaining,
    movementUses: previous.actionEconomy.movementUses
  };
  const current = next.actionEconomy;
  for (const key of ["action", "bonusAction", "reaction"]) {
    const spent =
      (previous.actionEconomy.maximum?.[key] ?? 0) -
      previous.actionEconomy[key];
    if (current.maximum?.[key] != null && spent >= 0)
      current[key] = Math.max(0, current.maximum[key] - spent);
  }
  let result = { ...block, Cardenveil: next };
  if (definition.npcDefinition) {
    // Native defense and stats already come from the newly parsed definition.
    delete next.instanceEdits.armor;
  } else {
    const before = initial.Cardenveil;
    for (const key of Object.keys(stats) as (keyof typeof stats)[]) {
      if (before.stats[key].score !== definition.stats[key].score)
        result = changeInstance(
          result,
          key,
          definition.stats[key].score,
          actor.CurrentHP(),
          actor.TemporaryHP()
        );
    }
    for (const key of Object.keys({ ...derived, ...defenses }) as (
      | keyof typeof derived
      | keyof typeof defenses
    )[]) {
      if (before.combat[key] !== definition.combat[key])
        result = changeInstance(
          result,
          key,
          definition.combat[key],
          actor.CurrentHP(),
          actor.TemporaryHP()
        );
    }
  }
  const health = definition.combat.hp;
  const original = initial.Cardenveil.combat.hp;
  const hp =
    definition.npcDefinition || health.current === original.current
      ? actor.CurrentHP()
      : health.current;
  const temp =
    definition.npcDefinition || health.temporary === original.temporary
      ? actor.TemporaryHP()
      : health.temporary;
  if (health.maximum != null)
    result = changeInstance(result, "maximum", health.maximum, hp, temp);
  actor.StatBlock(result);
  actor.CurrentHP(result.Cardenveil.combat.hp.current);
  actor.TemporaryHP(result.Cardenveil.combat.hp.temporary);
  actor.Encounter.EvaluateCardenveilEvents();
}

export function InstanceEditor({
  actor,
  advanced
}: {
  actor: Combatant;
  advanced: () => void;
}) {
  const tracker = React.useContext(InitiativeTrackerContext);
  const creature = useSubscription(actor.StatBlock).Cardenveil;
  const hp = useSubscription(actor.CurrentHP);
  const temp = useSubscription(actor.TemporaryHP);
  const alias = useSubscription(actor.Alias);
  const baseName = useSubscription(actor.StatBlock).Name;
  const initiative = useSubscription(actor.Initiative);
  const role = useSubscription(actor.CardenveilRole);
  const hidden = useSubscription(actor.Hidden);
  const [nameDraft, setNameDraft] = React.useState<string>();
  const [initiativeDraft, setInitiativeDraft] = React.useState<string>();
  // Identity edits are undoable from the event log, like the numbers below.
  const logged = (label: string, change: () => void) => {
    const restore = actor.Encounter.checkpoint();
    change();
    tracker.EventLog.AddEvent(actor.DisplayName() + " · " + label, restore);
  };
  const commitName = (text: string) => {
    setNameDraft(undefined);
    const next = text.trim() === baseName ? "" : text.trim();
    if (next !== alias) logged("Nom", () => actor.Alias(next));
  };
  const commitInitiative = (text: string) => {
    setInitiativeDraft(undefined);
    const value = Number(text);
    if (!text.trim() || !Number.isFinite(value) || value === initiative)
      return;
    logged("Initiative", () => {
      actor.Initiative(value);
      actor.Encounter.SortByInitiative(true);
    });
  };
  const blurOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
    }
    if (event.key === "Escape") {
      setNameDraft(undefined);
      setInitiativeDraft(undefined);
    }
  };
  const [api, setApi] = React.useState(window.CardenveilAtelier);
  React.useEffect(() => {
    if (!api && creature.sourceCharacter)
      loadAtelier()
        .then(setApi)
        .catch(() => {});
  }, []);
  const source: any = creature.sourceCharacter;
  const calculated =
    source &&
    api?.combatStats({
      ...source,
      derived: { ...source.derived, pvActuels: hp }
    });
  const values = {
    ...creature.combat,
    ...creature.combat.hp,
    current: hp,
    temporary: temp,
    passiveArmor:
      creature.instanceEdits?.armor ??
      calculated?.armure ??
      creature.combat.passiveArmor,
    parade: calculated?.parade ?? creature.combat.parade,
    speed: calculated?.mouvement ?? creature.combat.speed,
    initiative: calculated?.initiative ?? creature.combat.initiative
  };
  const [draft, setDraft] = React.useState<{ key: Field; text: string }>();
  const undo = React.useRef<() => void>();
  function input(key: Field, label: string, min = 0, step = 1) {
    const value = key in stats ? creature.stats[key].score : values[key];
    const apply = (raw: string) => {
      const num = Number(raw);
      if (
        !raw.trim() ||
        !Number.isFinite(num) ||
        num < min ||
        num % step !== 0 ||
        num === value
      )
        return;
      if (key === "current" && values.maximum != null && num > values.maximum)
        return;
      if (!undo.current) undo.current = actor.Encounter.checkpoint();
      const next = changeInstance(
        actor.StatBlock(),
        key,
        num,
        actor.CurrentHP(),
        actor.TemporaryHP()
      );
      actor.StatBlock(next);
      actor.CurrentHP(next.Cardenveil.combat.hp.current);
      actor.TemporaryHP(next.Cardenveil.combat.hp.temporary);
    };
    return (
      <label key={key}>
        {label}
        <input
          type="number"
          aria-label={label}
          min={Number.isFinite(min) ? min : undefined}
          step={step}
          max={key === "current" ? values.maximum : undefined}
          placeholder="—"
          value={draft?.key === key ? draft.text : value ?? ""}
          onFocus={e => e.target.select()}
          onChange={e => {
            const text = e.currentTarget.value;
            setDraft({ key, text });
            // Don't clamp current HP to a partially typed maximum.
            if (key !== "maximum") apply(text);
          }}
          onBlur={e => {
            if (key === "maximum") apply(e.currentTarget.value);
            setDraft(undefined);
            if (undo.current) {
              tracker.EventLog.AddEvent(
                actor.DisplayName() + " · " + label,
                undo.current
              );
              undo.current = undefined;
              if (key === "current" || key === "maximum")
                actor.Encounter.EvaluateCardenveilEvents();
            }
          }}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
      </label>
    );
  }
  return (
    <section className="cv-instance" aria-label="Édition en combat">
      <div className="cv-instance-grid cv-identity">
        <label className="cv-instance-name">
          Nom
          <input
            type="text"
            aria-label="Nom"
            placeholder={baseName}
            value={nameDraft ?? (alias || baseName)}
            onFocus={e => e.target.select()}
            onChange={e => setNameDraft(e.currentTarget.value)}
            onBlur={e => commitName(e.currentTarget.value)}
            onKeyDown={blurOnEnter}
          />
        </label>
        <label>
          Initiative
          <input
            type="number"
            aria-label="Initiative"
            value={initiativeDraft ?? initiative}
            onFocus={e => e.target.select()}
            onChange={e => setInitiativeDraft(e.currentTarget.value)}
            onBlur={e => commitInitiative(e.currentTarget.value)}
            onKeyDown={blurOnEnter}
          />
        </label>
        <label>
          Rôle
          <select
            aria-label="Rôle"
            value={role}
            onChange={e => {
              const value = e.currentTarget.value as typeof role;
              logged("Rôle", () => actor.CardenveilRole(value));
            }}
          >
            <option value="pj">PJ</option>
            <option value="allie">Allié</option>
            <option value="ennemi">Ennemi</option>
            <option value="renfort">Renfort</option>
          </select>
        </label>
        <label className="cv-instance-check">
          <input
            type="checkbox"
            checked={hidden}
            onChange={e => {
              const value = e.currentTarget.checked;
              logged(value ? "Masqué" : "Visible", () => actor.Hidden(value));
            }}
          />
          Masqué aux joueurs
        </label>
      </div>
      <div className="cv-instance-grid cv-vitals">
        {input("current", "PV actuels")}
        {input("maximum", "PV max", 1)}
        {input("temporary", "PV temp.")}
        {input("passiveArmor", "Armure")}
      </div>
      <div className="cv-instance-grid cv-attributes">
        {Object.entries(stats).map(([key, name]) => input(key as Field, name))}
      </div>
      <div className="cv-instance-grid">
        {input("parade", "Parade")}
        {input("deflection", "Déflexion")}
        {input("speed", "Vitesse (m)", 0, 0.5)}
        {input("initiative", "Mod. init.", -Infinity)}
      </div>
      <div className="cv-instance-actions">
        <button type="button" onClick={advanced}>
          <i aria-hidden="true" className="fas fa-sliders-h" /> Fiche complète
        </button>
        <button type="button" onClick={() => actor.EditingInstance(false)}>
          <i aria-hidden="true" className="fas fa-check" /> Terminé
        </button>
      </div>
    </section>
  );
}
