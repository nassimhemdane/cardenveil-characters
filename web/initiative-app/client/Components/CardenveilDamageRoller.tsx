import { initiativeUi } from "./InitiativeUi";
import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
import { rollNativeDamage } from "../CardenveilRules/NativeDamage";
import { DiceDisplayContext } from "./DiceDisplay";
import { EventLogContext } from "../Widgets/EventLogContext";

/** Shared explicit DB/VB resolver: no interpretation of unstructured character prose. */
export function CardenveilDamageRoller({
  creature
}: {
  creature: CardenveilCreature;
}) {
  const [mode, setMode] = React.useState("DB");
  const [value, setValue] = React.useState(1);
  const [sides, setSides] = React.useState(8);
  const [stat, setStat] = React.useState("force");
  const [bonus, setBonus] = React.useState(0);
  const [agile, setAgile] = React.useState(false);
  const [advantage, setAdvantage] = React.useState(0);
  const [disadvantage, setDisadvantage] = React.useState(0);
  const [message, setMessage] = React.useState("");
  const display = React.useContext(DiceDisplayContext);
  const log = React.useContext(EventLogContext);
  const roll = () => {
    try {
      const npc = {
        stats: Object.fromEntries(
          Object.entries(creature.stats).map(([key, score]) => [
            key,
            score.score
          ])
        ),
        derived: { seuilMiss: creature.combat.missThreshold },
        weapons: [
          {
            id: "manual",
            de: sides,
            caracteristique: stat,
            bonusDegats: bonus,
            proprietes: agile ? ["Finesse"] : []
          }
        ]
      };
      const result = rollNativeDamage(
        { mode, value, weaponId: "manual" },
        npc,
        advantage,
        disadvantage,
        Math.random,
        initiativeUi().independentDb
      );
      const text = `${result.formula} : dés [${result.dice}], retenus [${
        result.retained
      }], explosions [${result.explosions}], total ${result.total}${
        result.miss ? " · MISS" : ""
      }${result.critical ? " · CRITIQUE" : ""}${
        result.truncated ? " · poursuivre les explosions manuellement" : ""
      }`;
      setAdvantage(0);setDisadvantage(0);
      setMessage("");
      log?.(`**${creature.identity.name}** : ${text}`);
      const dice = [...result.retained, ...result.explosions];
      if (dice.length)
        display.show({
          label: creature.identity.name,
          formula: result.formula,
          rolls: dice,
          diceTypes: dice.map(() => result.sides),
          unit:"DÉGÂTS", total: Math.floor(result.total),actor:creature.identity.name,miss:result.miss,critical:result.critical,keptCount:result.retained.length
        });
    } catch (error) {
      setMessage(String(error.message || error));
    }
  };
  return (
    <details className="c-native-damage-roller">
      <summary>Jet de dégâts DB / VB / fixes</summary>
      <p>
        Résolution commune aux PJ et PNJ. Les ressources et cibles restent à
        gérer sur la capacité.
      </p>
      <div className="c-native-grid">
        <label>
          Mode de dégâts
          <select value={mode} onChange={event => setMode(event.target.value)}>
            <option>DB</option>
            <option>VB</option>
            <option value="FIXED">Fixes</option>
          </select>
        </label>
        <label>
          {mode === "DB"
            ? "Multiplicateur DB"
            : mode === "VB"
            ? "Nombre de d6"
            : "Dégâts fixes"}
          <input
            type="number"
            min="0"
            step={mode === "DB" ? "any" : "1"}
            value={value}
            onChange={event => setValue(Number(event.target.value))}
          />
        </label>
        {mode === "DB" && (
          <>
            <label>
              Dé d'arme
              <input
                type="number"
                min="2"
                value={sides}
                onChange={event => setSides(Number(event.target.value))}
              />
            </label>
            <label>
              Caractéristique
              <select
                value={stat}
                onChange={event => setStat(event.target.value)}
              >
                {Object.keys(creature.stats).map(key => (
                  <option key={key}>{key}</option>
                ))}
              </select>
            </label>
            <label>
              Bonus X
              <input
                type="number"
                value={bonus}
                onChange={event => setBonus(Number(event.target.value))}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={agile}
                onChange={event => setAgile(event.target.checked)}
              />
              Agile / Finesse
            </label>
          </>
        )}
        <label>
          Avantages
          <input
            type="number"
            min="0"
            max="100"
            value={advantage}
            onChange={event => setAdvantage(Number(event.target.value))}
          />
        </label>
        <label>
          Désavantages
          <input
            type="number"
            min="0"
            max="100"
            value={disadvantage}
            onChange={event => setDisadvantage(Number(event.target.value))}
          />
        </label>
      </div>
      <button type="button" onClick={roll}>
        Lancer les dégâts
      </button>
      {message&&<p role="alert">{message}</p>}
    </details>
  );
}
