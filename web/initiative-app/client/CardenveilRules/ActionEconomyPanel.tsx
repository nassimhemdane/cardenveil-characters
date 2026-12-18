import * as React from "react";
import { AtelierWidget } from "../Components/AtelierWidget";
import { Combatant } from "../Combatant/Combatant";
import { NativeNpcEconomy } from "../Components/NativeNpcStatBlock";
import {
  adjustCustomResource,
  spendAction,
  SpendableAction
} from "./EncounterRules";

export function ActionEconomyPanel({ combatant }: { combatant: Combatant }) {
  const block = combatant.StatBlock();
  const creature = block.Cardenveil;
  if (!creature) return null;
  if (creature.npcDefinition) return <NativeNpcEconomy combatant={combatant} />;
  const updateCreature = (next: typeof creature) =>
    combatant.StatBlock({ ...block, Cardenveil: next });
  const spend = (kind: SpendableAction) => {
    const economy = spendAction(creature.actionEconomy, kind);
    if (economy) updateCreature({ ...creature, actionEconomy: economy });
  };
  const spendLegendary = (kind: "legendaryActions" | "legendaryBreaks") => {
    const reserve = creature.combat[kind];
    if (reserve.current < 1) return;
    updateCreature({
      ...creature,
      combat: {
        ...creature.combat,
        [kind]: { ...reserve, current: reserve.current - 1 }
      }
    });
  };
  const changeResource = (name: string, delta: number) =>
    updateCreature({
      ...creature,
      combat: {
        ...creature.combat,
        resources: {
          ...creature.combat.resources,
          [name]: adjustCustomResource(
            creature.combat.resources[name],
            delta,
            false
          )
        }
      }
    });
  const legendary =
    creature.combat.legendaryActions.maximum > 0 ||
    creature.combat.legendaryBreaks.maximum > 0;
  return (
    <section className="c-action-economy" aria-label="Économie d’action">
      <h4>
        Économie d’action <small>par round</small>
      </h4>
      <AtelierWidget
        kind="resources"
        model={{
          resources: [
            {
              key: "action",
              label: "Action",
              current: creature.actionEconomy.action,
              maximum: creature.actionEconomy.maximum?.action ?? 1
            },
            {
              key: "bonusAction",
              label: "Bonus",
              current: creature.actionEconomy.bonusAction,
              maximum: creature.actionEconomy.maximum?.bonusAction ?? 1
            },
            {
              key: "reaction",
              label: "Réaction",
              current: creature.actionEconomy.reaction,
              maximum: creature.actionEconomy.maximum?.reaction ?? 1
            },
            {
              key: "movement",
              label: "Mouvement",
              current: creature.actionEconomy.movementUses,
              maximum: 1
            }
          ],
          onToggle: key => {
            if (key === "movement")
              updateCreature({
                ...creature,
                actionEconomy: {
                  ...creature.actionEconomy,
                  movementUses: 0,
                  movementRemaining: 0
                }
              });
            else spend(key);
          }
        }}
        fallback={
          <div className="c-action-economy__buttons">
            <button
              type="button"
              disabled={creature.actionEconomy.action < 1}
              onClick={() => spend("action")}
            >
              Action · {creature.actionEconomy.action}
            </button>
            <button
              type="button"
              disabled={
                creature.actionEconomy.action +
                  creature.actionEconomy.bonusAction <
                1
              }
              onClick={() => spend("bonusAction")}
            >
              Bonus · {creature.actionEconomy.bonusAction}
            </button>
            <button
              type="button"
              disabled={
                creature.actionEconomy.action +
                  creature.actionEconomy.bonusAction +
                  creature.actionEconomy.reaction <
                1
              }
              onClick={() => spend("reaction")}
            >
              Réaction · {creature.actionEconomy.reaction}
            </button>
            <button
              type="button"
              disabled={creature.actionEconomy.movementUses < 1}
              onClick={() =>
                updateCreature({
                  ...creature,
                  actionEconomy: {
                    ...creature.actionEconomy,
                    movementUses: 0,
                    movementRemaining: 0
                  }
                })
              }
            >
              Mouvement · {creature.actionEconomy.movementRemaining} m
            </button>
          </div>
        }
      />
      <small>
        Mouvement restant : {creature.actionEconomy.movementRemaining} m
      </small>
      {creature.actionEconomy.bonusAction < 1 &&
        creature.actionEconomy.action > 0 && (
          <button type="button" onClick={() => spend("bonusAction")}>
            Bonus avec une action
          </button>
        )}
      {creature.actionEconomy.reaction < 1 &&
        creature.actionEconomy.action + creature.actionEconomy.bonusAction >
          0 && (
          <button type="button" onClick={() => spend("reaction")}>
            Réaction avec une autre action
          </button>
        )}
      {legendary && (
        <div className="c-action-economy__legendary">
          {creature.combat.legendaryActions.maximum > 0 && (
            <button
              type="button"
              disabled={creature.combat.legendaryActions.current < 1}
              onClick={() => spendLegendary("legendaryActions")}
            >
              Action légendaire {creature.combat.legendaryActions.current}/
              {creature.combat.legendaryActions.maximum}
            </button>
          )}
          {creature.combat.legendaryBreaks.maximum > 0 && (
            <button
              type="button"
              title={creature.combat.legendaryBreaks.activation || ""}
              disabled={creature.combat.legendaryBreaks.current < 1}
              onClick={() => spendLegendary("legendaryBreaks")}
            >
              Rupture légendaire {creature.combat.legendaryBreaks.current}/
              {creature.combat.legendaryBreaks.maximum}
            </button>
          )}
        </div>
      )}
      {Object.entries(creature.combat.resources).length > 0 && (
        <div className="c-action-economy__resources">
          {Object.entries(creature.combat.resources).map(([name, resource]) => (
            <span key={name}>
              <b>{name}</b> {resource.current}/{resource.maximum}
              <button
                type="button"
                onClick={() => changeResource(name, -1)}
                disabled={resource.current <= 0}
              >
                −
              </button>
              <button
                type="button"
                onClick={() => changeResource(name, 1)}
                disabled={resource.current >= resource.maximum}
              >
                +
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
