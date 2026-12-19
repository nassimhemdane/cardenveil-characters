import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
import { loadAtelier } from "./AtelierWidget";
export function PlayerSecondary({
  creature
}: {
  creature: CardenveilCreature;
}) {
  const [derived, setDerived] = React.useState<any>(null);
  React.useEffect(() => {
    let active = true;
    if (creature.sourceCharacter && typeof fetch === "function")
      loadAtelier()
        .then(api => {
          if (active) setDerived(api.combatStats(creature.sourceCharacter));
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [creature.sourceCharacter]);
  const zone = derived?.zoneControle ?? (creature.sourceCharacter as any)?.derived?.zoneControle;
  return (
    <div className="c-sheet-secondary">
      {[
        ["Parade", derived?.parade ?? creature.combat.parade],
        ["Init.", derived?.initiative ?? creature.combat.initiative],
        ["Armure", creature.instanceEdits?.armor ?? derived?.armure ?? creature.combat.passiveArmor],
        ["Vitesse", `${derived?.mouvement ?? creature.combat.speed} m`]
      ].map(([label, value]) => (
        <div key={label}>
          <span className="stat-label">{label}</span>
          <span>{value}</span>
        </div>
      ))}
      {zone != null && <ControlZone value={zone} />}
    </div>
  );
}

export function ControlZone({value}: {value: string | number}) {
  return <div className="cv-zone" title="Zone de contrôle">
    <span className="stat-label">Contrôle</span>
    <span>{value} m</span>
  </div>;
}
