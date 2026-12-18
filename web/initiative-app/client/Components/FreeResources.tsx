import { EventLogContext } from "../Widgets/EventLogContext";
import * as React from "react";
import { Combatant } from "../Combatant/Combatant";
import { AtelierWidget } from "./AtelierWidget";
export function FreeResources({ combatant }: { combatant: Combatant }) {
  const log = React.useContext(EventLogContext);
  const block = combatant.StatBlock(),
    creature = block.Cardenveil;
  if (!creature) return null;
  const resources = [
    ["action", "Action"],
    ["bonusAction", "Bonus"],
    ["reaction", "Réaction"]
  ]
    .filter(([key]) => creature.actionEconomy[key] != null)
    .map(([key, label]) => ({
      key,
      label,
      current: creature.actionEconomy[key],
      maximum:
        creature.actionEconomy.maximum?.[key] ??
        Math.max(1, creature.actionEconomy[key])
    }));
  if (creature.combat.legendaryBreaks.maximum > 0)
    resources.push({
      key: "rupture",
      label: "Ruptures",
      current: creature.combat.legendaryBreaks.current,
      maximum: creature.combat.legendaryBreaks.maximum
    });
  const toggle = (key: string, _index: number, value: number) => {
    const restore=combatant.Encounter?.checkpoint?.();
    const live = combatant.StatBlock();
    combatant.StatBlock({
      ...live,
      Cardenveil:
        key === "rupture"
          ? {
              ...live.Cardenveil,
              combat: {
                ...live.Cardenveil.combat,
                legendaryBreaks: {
                  ...live.Cardenveil.combat.legendaryBreaks,
                  current: value
                }
              }
            }
          : {
              ...live.Cardenveil,
              actionEconomy: { ...live.Cardenveil.actionEconomy, [key]: value }
            }
    });
    log?.(`${combatant.DisplayName()} · ${resources.find(item=>item.key===key)?.label} · ${value}`,restore);
  };
  const updateEconomy = (patch: Partial<typeof creature.actionEconomy>) => {
    const restore=combatant.Encounter?.checkpoint?.();
    const live = combatant.StatBlock();
    combatant.StatBlock({
      ...live,
      Cardenveil: {
        ...live.Cardenveil,
        actionEconomy: { ...live.Cardenveil.actionEconomy, ...patch }
      }
    });
    log?.(`${combatant.DisplayName()} · Mouvement`,restore);
  };
  const legendary = creature.combat.legendaryActions;
  return (
    <section className="v2-resources">
      <AtelierWidget
        kind="resources"
        model={{ resources, reversible: true, onToggle: toggle }}
        fallback={
          <div>
            {resources.map(resource => (
              <button
                type="button"
                key={resource.key}
                onClick={() =>
                  toggle(
                    resource.key,
                    0,
                    resource.current ? resource.current - 1 : resource.maximum
                  )
                }
              >
                {resource.label} {resource.current}/{resource.maximum}
              </button>
            ))}
          </div>
        }
      />
      {(creature.combat.speed > 0 ||
        legendary.maximum > 0 ||
        Object.keys(creature.combat.resources || {}).length > 0) && (
        <div className="v2-resource-secondary">
          {creature.combat.speed > 0 && (
            <label>
              Mouv.{" "}
              <input
                aria-label="Mouvement disponible"
                type="checkbox"
                checked={creature.actionEconomy.movementUses > 0}
                onChange={event =>
                  updateEconomy({
                    movementUses: event.target.checked
                      ? Math.max(
                          1,
                          creature.actionEconomy.maximum?.movementUses || 1
                        )
                      : 0
                  })
                }
              />
              <input
                aria-label="Mouvement restant"
                type="number"
                min="0"
                step="0.5"
                value={creature.actionEconomy.movementRemaining ?? 0}
                onChange={event =>
                  updateEconomy({
                    movementRemaining: Math.max(
                      0,
                      Number(event.target.value) || 0
                    )
                  })
                }
              />{" "}
              m
            </label>
          )}
          {legendary.maximum > 0 && (
            <AtelierWidget
              kind="resources"
              model={{
                reversible: true,
                resources: [
                  {
                    key: "legendary",
                    label: "Légendaires",
                    current: legendary.current,
                    maximum: legendary.maximum
                  }
                ],
                onToggle: (_key, _index, current) => {
                  const live = combatant.StatBlock();
                  combatant.StatBlock({
                    ...live,
                    Cardenveil: {
                      ...live.Cardenveil,
                      combat: {
                        ...live.Cardenveil.combat,
                        legendaryActions: {
                          ...live.Cardenveil.combat.legendaryActions,
                          current
                        }
                      }
                    }
                  });
                }
              }}
            />
          )}
          {Object.entries(creature.combat.resources || {}).map(
            ([name, resource]) => (
              <label key={name}>
                {name}{" "}
                <input
                  aria-label={`Ressource ${name}`}
                  type="number"
                  min="0"
                  value={resource.current}
                  onChange={event => {
                    const live = combatant.StatBlock();
                    combatant.StatBlock({
                      ...live,
                      Cardenveil: {
                        ...live.Cardenveil,
                        combat: {
                          ...live.Cardenveil.combat,
                          resources: {
                            ...live.Cardenveil.combat.resources,
                            [name]: {
                              ...live.Cardenveil.combat.resources[name],
                              current: Math.max(
                                0,
                                Number(event.target.value) || 0
                              )
                            }
                          }
                        }
                      }
                    });
                  }}
                />
                {resource.maximum != null && <small>/{resource.maximum}</small>}
              </label>
            )
          )}
        </div>
      )}
    </section>
  );
}
