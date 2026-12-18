import { ControlZone } from "./PlayerSecondary";
import { payAfterRoll } from "./ActionPayment";
import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
import { NativeObject } from "../../common/CardenveilNpc";
import { Combatant } from "../Combatant/Combatant";
import {
  NativeDamageResult,
  rollNativeCapacity,
  discardedDice
} from "../CardenveilRules/NativeDamage";
import { TextEnricherContext } from "../TextEnricher/TextEnricher";
import { EventLogContext } from "../Widgets/EventLogContext";
import { DiceDisplayContext } from "./DiceDisplay";
import { AtelierWidget } from "./AtelierWidget";
import { CombatantSheetContext } from "../CardenveilRules/SheetContext";
import { HumanFields, DefenseSummary, meaningful } from "./HumanFields";
import { GiveItemTool } from "./GiveItemTool";
import { FreeResources } from "./FreeResources";
import { CompactEquipment } from "./CompactEquipment";
import { BaseAttackPanel, BaseDamageProvider, useBaseDamage, rollAtelierDb } from "./WeaponAttack";

import { splitRolls, rollNotation } from "./RollNotation";
const list = (value: any): any[] => (Array.isArray(value) ? value : []);
const shown = (value: any) =>
  value == null
    ? "Non renseigné"
    : typeof value === "object"
    ? Object.values(value)
        .filter(item => typeof item !== "object")
        .join(" · ")
    : String(value);
const Field = ({ label, value }: { label: string; value: any }) =>
  meaningful(value) ? (
    <div>
      <span className="stat-label">{label}</span>
      <HumanFields value={value} />
    </div>
  ) : null;

export function NativeNpcStatBlock(props: React.ComponentProps<typeof NativeBody>) {
  return <BaseDamageProvider creature={props.creature}><NativeBody {...props}/></BaseDamageProvider>;
}
function NativeBody({
  creature,
  onChange
}: {
  creature: CardenveilCreature;
  onChange?: (creature: CardenveilCreature) => void;
}) {
  const npc = creature.npcDefinition,
    text = React.useContext(TextEnricherContext),
    combatant = React.useContext(CombatantSheetContext);
  const prose=(description:string)=><RollProse creature={creature} description={description}/>;
  const stats = ["force", "agilite", "esprit", "social"]
    .map(key => ({
      key,
      label: {
        force: "Force",
        agilite: "Agilité",
        esprit: "Esprit",
        social: "Social"
      }[key],
      value: npc.stats?.[key],
      modifier:
        typeof npc.stats?.[key] === "number"
          ? Math.floor((npc.stats[key] - 10) / 2)
          : null,
      expression:
        typeof npc.stats?.[key] === "number"
          ? `${
              Math.floor((npc.stats[key] - 10) / 2) >= 0 ? "+" : ""
            }${Math.floor((npc.stats[key] - 10) / 2)}`
          : ""
    }))
    .filter(stat => stat.value != null);
  const passiveExtras = [
    ["modesDeplacement", "Déplacements"],
    ["sens", "Sens"],
    ["effetsRegionaux", "Effets régionaux"]
  ].filter(
    ([key]) =>
      meaningful(npc.passives?.[key]) &&
      (key !== "modesDeplacement" ||
        list(npc.passives?.[key]).some(
          value => String(value).toLocaleLowerCase() !== "marche"
        ))
  );
  const normalize = (value: any) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const priorities = list(npc.directive?.prioritesCiblage).filter(
    item => !normalize(npc.directive?.description).includes(normalize(item))
  );
  const capacities = list(npc.capacities).filter(
    item => item && typeof item === "object"
  );
  return (
    <div className="c-cardenveil-statblock c-native-npc">
      <AtelierWidget
        kind="stats"
        model={{ items: stats, onroll: item => text.Roll(item.expression) }}
        fallback={
          <div className="c-cardenveil-statblock__stats">
            {stats.map(stat => (
              <div key={stat.key}>
                <span className="stat-label">{stat.label}</span>
                <span>
                  {shown(stat.value)}{" "}
                  {stat.modifier != null && text.EnrichModifier(stat.modifier)}
                </span>
              </div>
            ))}
          </div>
        }
      />
      <div className="c-sheet-secondary">
        {[
          ["Parade", npc.defense?.parade],
          ["Init.", npc.derived?.initiative],
          ["Armure", npc.defense?.armure],
          [
            "Vitesse",
            npc.derived?.mouvement == null ? null : `${npc.derived.mouvement} m`
          ],
          ["Percep.", npc.derived?.seuilPerception]
        ].map(([label, value]) => (
          <Field key={label} label={String(label)} value={value} />
        ))}
        {npc.derived?.zoneControle != null && <ControlZone value={npc.derived.zoneControle} />}
      </div>
      <DefenseSummary creature={creature} />

      {(npc.directive?.description ||
        priorities.length > 0 ||
        meaningful(npc.directive?.conditionsDefaite)) && (
        <div className="c-sheet-directive"><b>Doctrine</b> 
          {prose(String(npc.directive.description || ""))}
          {priorities.length > 0 && (
            <HumanFields value={{ prioritesCiblage: priorities }} />
          )}
          {meaningful(npc.directive?.conditionsDefaite) && (
            <HumanFields
              value={{ conditionsDefaite: npc.directive.conditionsDefaite }}
            />
          )}
        </div>
      )}

      {npc.legendaryBreaks?.sacrificeSupplementaire && (
        <small className="v2-legendary-note">
          Ruptures :{" "}
          {prose(String(npc.legendaryBreaks.sacrificeSupplementaire))}
        </small>
      )}
      {(list(npc.passives?.traits).some(meaningful) ||
        passiveExtras.length > 0) && (
        <section className="c-sheet-passives">
          <h4>PASSIFS</h4>
          {list(npc.passives?.traits)
            .filter(meaningful)
            .map((trait, index) => (
              <details key={index}>
                <summary>{shown(trait?.nom || "Trait")}</summary>
                {prose(
                  typeof trait === "string"
                    ? trait
                    : String(trait?.description || "")
                )}
              </details>
            ))}
          {passiveExtras.map(([key, label]) => (
            <details key={key}>
              <summary>{label}</summary>
              <HumanFields value={npc.passives[key]} />
            </details>
          ))}
        </section>
      )}
      {meaningful(npc.totem) && (
        <section>
          <h4>TOTEM</h4>
          <details>
            <summary>{shown(npc.totem.nom || "Totem")}</summary>
            {prose(String(npc.totem.description || ""))}
          </details>
        </section>
      )}
      <BaseAttackPanel creature={creature} />
      {["Action", "Bonus Action", "Réaction", "Autres"].map(usage => {
        const abilities = capacities.filter(ability =>
          usage === "Autres"
            ? !["Action", "Bonus Action", "Réaction"].includes(ability.usage)
            : ability.usage === usage
        );
        return abilities.length ? (
          <section className="c-native-ability-group" key={usage}>
            <h4>
              {usage === "Action"
                ? "ACTIONS"
                : usage === "Bonus Action"
                ? "BONUS ACTIONS"
                : usage === "Réaction"
                ? "RÉACTIONS"
                : "AUTRES CAPACITÉS"}
            </h4>
            {abilities.map((ability, index) => (
              <NativeCapacity
                key={ability.id || index}
                ability={ability}
                creature={creature}
                onChange={onChange}
              />
            ))}
          </section>
        ) : null;
      })}
      {meaningful(npc.skills?.maitrisees) && (
        <details>
          <summary>Compétences</summary>
          <HumanFields value={npc.skills.maitrisees} />
        </details>
      )}
      {!!list(npc.phases).length && (
        <details>
          <summary>Phases</summary>
          {list(npc.phases)
            .filter(Boolean)
            .map((phase, index) => (
              <article key={index}>
                <b>{shown(phase.nom)}</b>
                <Field label="Déclencheur" value={phase.declencheur} />
                {prose(String(phase.description || ""))}
                <Field
                  label="Modifications à arbitrer"
                  value={phase.modifications}
                />
                {onChange && (
                  <label>
                    <input
                      type="checkbox"
                      checked={(creature.activeNpcPhases || []).includes(
                        phase.id
                      )}
                      onChange={event =>
                        onChange({
                          ...creature,
                          activeNpcPhases: event.target.checked
                            ? [...(creature.activeNpcPhases || []), phase.id]
                            : (creature.activeNpcPhases || []).filter(
                                id => id !== phase.id
                              )
                        })
                      }
                    />
                    Phase active (validation MJ)
                  </label>
                )}
              </article>
            ))}
        </details>
      )}
      {list(npc.weapons).length > 0 || meaningful(npc.equipment) ? (
        <section>
          <h4>ÉQUIPEMENT</h4>
          <CompactEquipment source={npc} />
        </section>
      ) : null}
      <GiveItemTool creature={creature} onChange={onChange} />
      {meaningful(npc.narrative) && (
        <details>
          <summary>Profil narratif</summary>
          <HumanFields value={npc.narrative} />
        </details>
      )}
      {meaningful(npc.abstract) && (
        <details>
          <summary>
            Profil abstrait <small>Conception</small>
          </summary>
          <HumanFields value={npc.abstract} />
        </details>
      )}
      {meaningful(npc.loot) && (
        <details>
          <summary>Butin</summary>
          <HumanFields value={npc.loot} />
        </details>
      )}
    </div>
  );
}

function CapacityCost({code, cost}: {
  code?: string;
  cost?: { total?: number; color?: string };
}) {
  const match = /^([NR])(\d*)$/i.exec(code || "");
  const red = match ? match[1].toUpperCase() === "R" : cost?.color === "red";
  const category = match || red || cost?.color === "black"
    ? [red ? "Assaut" : "Manœuvre", match?.[2]].filter(Boolean).join(" ")
    : code === "AT" ? "" : code;
  if (!category && cost?.total == null) return null;
  return (
    <span className={`cv-cost${red ? " is-red" : ""}${cost?.total === 0 ? " is-free" : ""}`}>
      {category}
      {cost?.total != null && <strong aria-label={`Coût en cartes ${cost.total}`}>
        {cost.total === 0 ? "Gratuit" : cost.total}
      </strong>}
    </span>
  );
}

export function NativeCapacity({
  mainButton, proseOnly, ability,
  creature,
  onChange
}: {
  mainButton?: React.ReactNode;
  proseOnly?: boolean;
  ability: NativeObject;
  creature: CardenveilCreature;
  onChange?: (creature: CardenveilCreature) => void;
}) {
  const text = React.useContext(TextEnricherContext);
  const log = React.useContext(EventLogContext);
  const display = React.useContext(DiceDisplayContext);
  const [advantage, setAdvantage] = React.useState(0);
  const [engagement, setEngagement] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const {weapon} = useBaseDamage();
  const [result, setResult] = React.useState("");
  const actor = React.useContext(CombatantSheetContext);
  const invoke = async (only?: any) => {
    const damage = only ? [only] : list(ability.damage);
    const usesWeapon = damage.some(item=>item.mode==="DB");
    if (busy) return;
    setBusy(true);
    try {
      const npc = creature.npcDefinition || {
        ...(creature.sourceCharacter as any),
        atelierPlayer: !!creature.playerCharacter,
        stats: Object.fromEntries(Object.entries(creature.stats).map(([key,value])=>[key,value.score])),
        derived:{ seuilMiss: creature.combat.missThreshold }
      };
      const rolls = only?.mode==="DICE" ? [rollNotation(only,advantage)] : usesWeapon
        ? await Promise.all(
            damage.map(component =>
              component.mode === "DB"
                ? rollAtelierDb(
                    component,
                    npc,
                    weapon,
                    advantage,
                    engagement
                  )
                : Promise.resolve(
                    rollNativeCapacity(
                      { damage: [component] },
                      npc,
                      Math.max(0, advantage),
                      Math.max(0, -advantage)
                    )[0]
                  )
            )
          )
        : rollNativeCapacity(
            {damage},
            npc,
            Math.max(0, advantage),
            Math.max(0, -advantage)
          );
      const restore = !only && actor?.Encounter?.checkpoint?.();
      const paymentId = actor ? actor.Id + "-" + Date.now() : "";
      const cost = only ? "" : payAfterRoll(actor, ability,paymentId);
      const total = Math.floor(rolls.reduce((sum, roll) => sum + roll.total, 0));
      setResult("");
      log?.(`**${creature.identity.name} — ${ability.name || "Capacité"}** · ${ability.usage || ""}${rolls.length ? " · " + total : ""}${cost}`, restore ? ()=>{
        restore();
        document.querySelector<HTMLIFrameElement>(".initiative-hand")?.contentWindow?.postMessage({type:"initiative-refund",paymentId},location.origin);
      }:undefined);
      if (!rolls.length)
        display.show({
          label: String(ability.name || "Capacité"),
          actor: creature.identity.name,
          formula: "Résoudre la description",
          rolls: [],
          diceTypes: [],
          total: null
        });
      if (rolls.length > 1) {
        const retained = rolls.flatMap(roll => roll.retained),
          explosions = rolls.flatMap(roll => roll.explosions);
        display.show({
          label: shown(ability.name),
          actor: creature.identity.name,
          category: String(ability.usage || ""),
          formula: rolls.map(roll => roll.formula).join(" + "),
          total,
          rolls: [...retained, ...explosions],
          diceTypes: [
            ...rolls.flatMap(roll => roll.retained.map(() => roll.sides)),
            ...rolls.flatMap(roll => roll.explosions.map(() => roll.sides))
          ],
          keptCount: retained.length,
          discarded: rolls.flatMap(roll =>
            discardedDice(roll.dice, roll.retained)
          ),
          critical: rolls.some(roll => roll.critical),
          miss: rolls.every(roll => roll.miss),
          unit: "DÉGÂTS",
          components: rolls.map((roll, index) => ({
            label: [roll.formula, damage[index]?.damageType]
              .filter(Boolean)
              .join(" · "),
            total: roll.total
          })),
          breakdown: rolls.flatMap(
            (roll: Omit<NativeDamageResult, "mode" | "truncated">) => roll.breakdown?.length ? [roll.formula,...roll.breakdown] :
              `${roll.formula} : ${roll.total}${roll.miss ? " · MISS" : ""}${
                roll.critical ? " · CRITIQUE" : ""
              } · modificateur ${roll.modifier}`
          )
        });
        return;
      }
      rolls.forEach(roll => {
        const dice = [...roll.retained, ...roll.explosions];
        const sides = roll.sides;
        display.show({
          reroll: only ? ()=>invoke(only) : undefined,
          label: ability.name || "Capacité",
          formula: roll.formula,
          rolls: dice,
          diceTypes: dice.map(() => sides),
          total: Math.floor(roll.total),
          actor: creature.identity.name,
          category: String(ability.usage || ""),
          unit: only?.nonDamage ? "RÉSULTAT" : "DÉGÂTS",
          miss: roll.miss,
          critical: roll.critical,
          keptCount: roll.retained.length,
          discarded: discardedDice(roll.dice, roll.retained),
          breakdown: (roll as any).breakdown || [
            `Modificateur : ${roll.modifier}`
          ]
        });
      });
    } catch (error) {
      setResult(String(error.message || error));
    } finally {
      setAdvantage(0); setEngagement(0);
      setBusy(false);
    }
  };
  const damageLabel = list(ability.damage)
    .map(
      item =>
        `${item.value ?? "—"}${
          item.mode === "VB"
            ? "d6 VB"
            : item.mode === "DB"
            ? " DB"
            : " dégâts fixes"
        }${item.damageType ? ` · ${item.damageType}` : ""}`
    )
    .join(" + ");
  const parts = splitRolls(String(ability.description || ""), list(ability.damage));
  const formulaParts = splitRolls(String(ability.formula || ""),list(ability.damage));
  const options = [...list(ability.damage)];
  [...parts,...formulaParts].forEach(item => {
    if(typeof item !== "string" && !options.includes(item.component)) options.push(item.component);
  });
  const hasDice = options.some(item=>["DB","VB","DICE"].includes(item.mode));
  const hasWeapon = options.some(item=>item.mode==="DB");
  const chip = (item:any, label:string, key:number) =>
    <button key={key} type="button" className="rollable cv-notation" disabled={busy}
      onClick={()=>invoke(item)}>{label}</button>;
  const [parameters, setParameters] = React.useState(false);
  const renderParts = (tokens:typeof parts)=>tokens.map((part,index)=>typeof part === "string"
    ? <React.Fragment key={index}>{tokens.length===1 ? text.EnrichText(part) : part}</React.Fragment>
    : chip(part.component,part.label,index));
  if(proseOnly)return <span className="cv-prose">{renderParts(parts)}{result && <span role="alert">{result}</span>}</span>;
  return (
    <article className="v2-capacity c-native-capacity">
      <div className="v2-capacity-top">
        <div>
          <b>{shown(ability.name || "Capacité")}</b>{" "}
          <CapacityCost code={ability.code} cost={ability.cost} />
          {ability.formula && <div className="c-capacity-meta">{renderParts(formulaParts)}</div>}
          {damageLabel && <div className="c-capacity-meta">{list(ability.damage).map((component,i)=><React.Fragment key={i}>{i>0?" + ":""}{chip(component,damageLabel.split(" + ")[i],i)}</React.Fragment>)}</div>}
        </div>
        {mainButton || <button
          type="button"
          className={`v2-execute ${
            ability.cost?.color === "red" ? "is-red" : ""
          }`}
          disabled={busy}
          onClick={()=>invoke()}
          aria-label={`Utiliser ${shown(ability.name || "la capacité")}`}
        >
          {busy
            ? "…"
            : list(ability.damage)
                .map(
                  item =>
                    `${
                      typeof item.value === "number"
                        ? item.value.toLocaleString("fr-FR")
                        : item.value ?? ""
                    }${
                      item.mode === "VB"
                        ? "d6 VB"
                        : item.mode === "DB"
                        ? " DB"
                        : ""
                    }`
                )
                .join(" + ") || "Utiliser"}
        </button>}
        {hasDice && (
          <button
            type="button"
            aria-label={`Paramètres ${shown(ability.name)}`}
            aria-expanded={parameters}
            onClick={() => setParameters(!parameters)}
          >
            ⌄
          </button>
        )}
      </div>
      <div className="v2-description cv-prose">
        {renderParts(parts)}
      </div>
      {[
        ability.incantation && `Incantation : ${ability.incantation}`,
        ability.concentration && "Concentration",
        ability.trigger,
        ...Object.entries(ability.resourceCost || {})
          .filter(
            ([key, value]) =>
              Number(value) > 0 &&
              !(
                Number(value) === 1 &&
                key ===
                  {
                    Action: "actions",
                    "Bonus Action": "bonusActions",
                    Réaction: "reactions"
                  }[ability.usage]
              )
          )
          .map(
            ([key, value]) =>
              `${
                {
                  actions: "Action",
                  bonusActions: "Bonus",
                  reactions: "Réaction"
                }[key] || "Ressource"
              } × ${value}`
          )
      ].filter(Boolean).length > 0 && (
        <div className="v2-capacity-extra">
          {text.EnrichText(
            [
              ability.incantation && `Incantation : ${ability.incantation}`,
              ability.concentration && "Concentration",
              ability.trigger,
              ...Object.entries(ability.resourceCost || {})
                .filter(
                  ([key, value]) =>
                    Number(value) > 0 &&
                    !(
                      Number(value) === 1 &&
                      key ===
                        {
                          Action: "actions",
                          "Bonus Action": "bonusActions",
                          Réaction: "reactions"
                        }[ability.usage]
                    )
                )
                .map(
                  ([key, value]) =>
                    `${
                      {
                        actions: "Action",
                        bonusActions: "Bonus",
                        reactions: "Réaction"
                      }[key] || "Ressource"
                    } × ${value}`
                )
            ]
              .filter(Boolean)
              .join(" · ")
          )}
        </div>
      )}
      {ability.save && <HumanFields value={ability.save} />}
      {parameters && hasDice && (
        <div className="c-capacity-parameters">
          <div className="cv-roll-grid">{options.map((item,index)=>chip(item, item.label ||
            (item.mode==="VB"?item.value+"d6 VB":item.mode==="DB"?item.value+" DB":String(item.value)),index))}</div>
          <AtelierWidget
            kind="attack"
            model={{
              advantage,
              engagement,
              allowEngagement: hasWeapon,
              disabled: busy,
              onchange: next => {
                setAdvantage(next.advantage);
                setEngagement(next.engagement);
              }
            }}
          />
        </div>
      )}
      {result && <p role="alert">{result}</p>}
    </article>
  );
}

export function NativeNpcEconomy({ combatant }: { combatant: Combatant }) {
  return <FreeResources combatant={combatant} />;
}

export function RollProse({creature,description}:{creature:CardenveilCreature; description:string}) {
  const text=React.useContext(TextEnricherContext);
  if (!description || !/\d+(?:[.,]\d+)?\s*DB\b/i.test(description)) return text.EnrichText(description || "");
  return <NativeCapacity creature={creature} ability={{description,name:"Jet"}} proseOnly/>;
}
