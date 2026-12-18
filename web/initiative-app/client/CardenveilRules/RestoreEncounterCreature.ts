import { CardenveilCreature } from "../../common/CardenveilCreature";

/** Refresh sheet data while retaining the saved encounter's spent resources. */
export function restoreEncounterCreature(
  reference: CardenveilCreature,
  runtime: CardenveilCreature
): CardenveilCreature {
  if (!reference || !runtime) return runtime || reference;
  const reserve = (
    name: "legendaryActions" | "legendaryBreaks" | "legendaryReactions"
  ) => ({
    ...reference.combat[name],
    current: runtime.combat[name]?.current ?? reference.combat[name].current
  });
  return {
    ...reference,
    ...runtime,
    identity: Object.prototype.hasOwnProperty.call(runtime.identity, "gmNotes")
      ? { ...reference.identity, gmNotes: runtime.identity.gmNotes }
      : reference.identity,
    stats: reference.stats,
    skills: reference.skills,
    sourceCharacter: reference.sourceCharacter,
    npcDefinition: reference.npcDefinition,
    npcWarnings: reference.npcWarnings,
    library: reference.library,
    bossPhases: reference.bossPhases,
    abilities: reference.abilities.map(ability => {
      const saved = runtime.abilities.find(item => item.id === ability.id);
      return ability.limitedUses && saved?.limitedUses
        ? {
            ...ability,
            limitedUses: {
              ...ability.limitedUses,
              current: saved.limitedUses.current
            }
          }
        : ability;
    }),
    combat: {
      ...reference.combat,
      hp: {
        ...reference.combat.hp,
        current: runtime.combat.hp.current,
        temporary: runtime.combat.hp.temporary
      },
      legendaryActions: reserve("legendaryActions"),
      legendaryBreaks: reserve("legendaryBreaks"),
      legendaryReactions: reserve("legendaryReactions"),
      resources: Object.fromEntries(
        Object.entries({
          ...runtime.combat.resources,
          ...reference.combat.resources
        }).map(([name, value]) => [
          name,
          {
            ...value,
            current: runtime.combat.resources[name]
              ? runtime.combat.resources[name].current
              : value.current
          }
        ])
      )
    }
  };
}
