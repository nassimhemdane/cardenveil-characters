import { payAfterRoll } from "./ActionPayment";
import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
import { AtelierWidget, loadAtelier } from "./AtelierWidget";
import { DiceDisplayContext } from "./DiceDisplay";
import { EventLogContext } from "../Widgets/EventLogContext";
import { CombatantSheetContext } from "../CardenveilRules/SheetContext";
import { AtelierApi } from "./AtelierWidget";
import { initiativeUi } from "./InitiativeUi";
import {
  dbWeights,
  sumDbRolls,
  NativeDamageResult
} from "../CardenveilRules/NativeDamage";

type Choice = { id?: string; bonus?: number; type?: string; die?: string };
const choices = new WeakMap<object, Choice>();
const BaseContext = React.createContext<{
  weapon: any;
  picker: React.ReactNode;
  formula: string;
}>({ weapon: null, picker: null, formula: "" });
export const useBaseDamage = () => React.useContext(BaseContext);

export function BaseDamageProvider({
  creature,
  children
}: {
  creature: CardenveilCreature;
  children: React.ReactNode;
}) {
  const actor = React.useContext(CombatantSheetContext);
  const owner = actor || creature;
  const [choice, setChoice] = React.useState<Choice>(
    () => choices.get(owner) || {}
  );
  const [api, setApi] = React.useState<AtelierApi>();
  React.useEffect(() => {
    let active = true;
    if (typeof fetch === "function")
      loadAtelier()
        .then(value => {
          if (active) setApi(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const change = (next: Choice) => {
    choices.set(owner, next);
    setChoice(next);
  };
  const npc = creature.npcDefinition;
  const raw = npc?.weapons ?? (creature.sourceCharacter as any)?.weapons;
  const own = (Array.isArray(raw) ? raw : [])
    .filter(Boolean)
    .map((w, i) => ({ ...w, id: String(w.id ?? i) }));
  const catalogue = (api?.weapons || []).map((w, i) => ({
    ...w,
    id: "atelier-" + i,
    caracteristique: "force"
  }));
  const initialId = (Array.isArray(npc?.capacities) ? npc.capacities : [])
    .flatMap(a => a?.damage || [])
    .find(d => d?.mode === "DB")?.weaponId;
  const chosen = [...own, ...catalogue].find(w => w.id === choice.id);
  const selected = chosen ||
    own.find(w => w.id === initialId) ||
    own[0] || {
      id: "manual",
      nom: "Arme neutre",
      de: choice.die || "",
      caracteristique: "force"
    };
  const settings = choice.id && choice.id !== selected.id ? {} : choice;
  const source =
    settings.type === undefined
      ? selected
      : { ...selected, typeArme: settings.type };
  const stats =
    npc?.stats ||
    Object.fromEntries(
      Object.entries(creature.stats).map(([k, v]) => [k, v.score])
    );
  const profile = api?.weaponProfile?.(source);
  const attack = api?.attackWeapon?.(
    source,
    stats,
    creature.combat.missThreshold
  );
  const bonus = settings.bonus ?? attack?.bonus ?? 0;
  const weapon = { ...source, baseBonus: settings.bonus };
  const formula = attack?.de
    ? attack.de + (bonus < 0 ? " − " : " + ") + Math.abs(bonus)
    : "Choisir une arme";
  const option = (w: any) => (
    <option key={w.id} value={w.id}>
      {String(w.nom || w.name || "Arme")} · {String(w.de ?? "")}
    </option>
  );
  const picker = (
    <div className="c-weapon-picker">
      <label>
        Arme
        <select
          aria-label="Arme pour l’attaque"
          value={source.id}
          onChange={event => change({ id: event.target.value })}
        >
          {own.length ? (
            <optgroup label="Fiche">{own.map(option)}</optgroup>
          ) : (
            <option value="manual">Arme neutre</option>
          )}
          <optgroup label="Atelier">{catalogue.map(option)}</optgroup>
        </select>
      </label>
      <label>
        Type
        <select
          aria-label="Type d’arme pour l’attaque"
          value={profile?.type || ""}
          onChange={event =>
            change({ ...settings, id: source.id, type: event.target.value })
          }
        >
          <option value="">Neutre</option>
          {api?.weaponTypes?.map((item, i) => (
            <option key={i} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Bonus
        <input
          type="number"
          step="1"
          aria-label="Bonus de base"
          placeholder={String(attack?.bonus ?? 0)}
          value={settings.bonus ?? ""}
          onChange={event =>
            change({
              ...settings,
              id: source.id,
              bonus:
                event.target.value === ""
                  ? undefined
                  : event.target.valueAsNumber
            })
          }
        />
      </label>
      {source.id === "manual" && (
        <label>
          Dé
          <input
            aria-label="Dé d’arme neutre"
            placeholder="1d8"
            value={source.de}
            onChange={event => change({ ...choice, die: event.target.value })}
          />
        </label>
      )}
      {profile?.properties.length > 0 && (
        <small>{profile.properties.join(" · ")}</small>
      )}
    </div>
  );
  return (
    <BaseContext.Provider value={{ weapon, picker, formula }}>
      {children}
    </BaseContext.Provider>
  );
}

export async function rollAtelierDb(
  component: any,
  npc: any,
  weapon: any,
  advantage: number,
  engagement = 0
): Promise<NativeDamageResult & { breakdown: string[] }> {
  const api = await loadAtelier();
  if (!weapon?.de)
    throw new Error("Choisissez une arme ou un dé dans les dégâts de base.");
  const weights = dbWeights(component.value, initiativeUi().independentDb);
  const rolls: NativeDamageResult[] = [];
  for (const _weight of weights) {
    const result = await api.attack(weapon, npc.stats, npc.derived.seuilMiss, {
      advantage,
      engagement,
      bonus: weapon.baseBonus,
      race: npc.identity?.race,
      decayAdvantage: !!npc.atelierPlayer
    });
    const stage = result.stages[0];
    rolls.push({
      mode: "DB",
      formula: `1 DB · ${weapon.nom || "Arme neutre"} · 1d${result.sides} ${
        result.weaponBonus < 0 ? "−" : "+"
      } ${Math.abs(result.weaponBonus)}`,
      sides: result.sides,
      dice: stage.dice,
      retained: [result.kept],
      explosions: result.stages.slice(1).flatMap(item => item.dice),
      modifier: result.weaponBonus,
      total: Math.max(0, result.total),
      miss: result.miss,
      critical: result.critCount > 0,
      truncated: result.critCount >= 100,
      breakdown: result.breakdown
    });
  }
  return sumDbRolls(component.value, weights, rolls);
}
export function BaseAttackPanel({
  creature,
  onChange
}: {
  creature: CardenveilCreature;
  onChange?: (creature: CardenveilCreature) => void;
}) {
  const { weapon, picker, formula } = useBaseDamage();
  const [open, setOpen] = React.useState(false);
  const [advantage, setAdvantage] = React.useState(0),
    [engagement, setEngagement] = React.useState(0),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState("");
  const combatant = React.useContext(CombatantSheetContext),
    display = React.useContext(DiceDisplayContext),
    log = React.useContext(EventLogContext);
  const attack = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await loadAtelier();
      const current = combatant?.StatBlock().Cardenveil || creature;
      const npc = current.npcDefinition || {
        identity: (current.sourceCharacter as any)?.identity,
        atelierPlayer: !!current.playerCharacter,
        stats: Object.fromEntries(
          Object.entries(current.stats).map(([key, value]) => [
            key,
            value.score
          ])
        ),
        derived: { seuilMiss: current.combat.missThreshold }
      };
      const result = await rollAtelierDb(
        { value: 1 },
        npc,
        weapon,
        advantage,
        engagement
      );
      const restore = combatant?.Encounter?.checkpoint?.();
      payAfterRoll(combatant, { usage: "Action" });
      display.show({
        label: "Attaque de base",
        actor: current.identity.name,
        formula: result.formula,
        rolls: [...result.retained, ...result.explosions],
        diceTypes: [...result.retained, ...result.explosions].map(
          () => result.sides
        ),
        total: result.total,
        miss: result.miss,
        critical: result.critical,
        keptCount: 1,
        breakdown: result.breakdown,
        unit: "DÉGÂTS"
      });
      log?.(
        `**${current.identity.name} — Attaque de base** : ${result.formula}, total **${result.total}**.`,
        restore
      );
    } catch (reason) {
      setError(reason.message || String(reason));
    } finally {
      setAdvantage(0);
      setEngagement(0);
      setBusy(false);
    }
  };
  return (
    <section className="c-basic-attack">
      <div className="db-row">
        <b>Dégâts de base</b>
        <button
          type="button"
          className="db-formula"
          aria-label="Attaquer"
          disabled={busy}
          onClick={() => (weapon?.de ? attack() : setOpen(true))}
        >
          {formula}
        </button>
        <button
          type="button"
          aria-label="Modifier les dégâts de base"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "⌃" : "⌄"}
        </button>
      </div>
      {open && (
        <div className="c-capacity-parameters">
          {picker}
          <AtelierWidget
            kind="attack"
            model={{
              advantage,
              engagement,
              disabled: busy,
              preview: `${
                1 + 2 * Math.abs(advantage - engagement)
              } dés · conserver ${
                advantage - engagement > 0
                  ? "le meilleur"
                  : advantage - engagement < 0
                  ? "le moins bon"
                  : "le dé"
              }`,
              onchange: next => {
                setAdvantage(next.advantage);
                setEngagement(next.engagement);
              }
            }}
          />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
