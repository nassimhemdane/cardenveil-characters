import * as React from "react";
import { dataLabel } from "./StructuredData";
import { CardenveilCreature } from "../../common/CardenveilCreature";
const extraLabels: Record<string, string> = {
  background: "Histoire",
  role: "Rôle",
  personnalite: "Personnalité",
  objectifs: "Objectifs",
  comportement: "Comportement",
  habitat: "Habitat",
  origine: "Origine",
  liens: "Liens",
  apparence: "Apparence",
  global: "Global",
  economieActions: "Économie d’actions"
};
const label = (key: string) => extraLabels[key] || dataLabel(key);
const hidden = new Set([
  "id",
  "schema",
  "schemaVersion",
  "templateId",
  "weaponId",
  "deflexion",
  "déflexion",
  "bonusDegats",
  "sourceCharacter",
  "npcDefinition"
]);
export const meaningful = (value: any): boolean =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  (Array.isArray(value)
    ? value.some(meaningful)
    : typeof value === "object"
    ? Object.values(value).some(meaningful)
    : true);
export function HumanFields({ value }: { value: any }) {
  if (!meaningful(value)) return null;
  if (typeof value !== "object")
    return (
      <span>
        {typeof value === "boolean" ? (value ? "Oui" : "Non") : String(value)}
      </span>
    );
  if (Array.isArray(value))
    return (
      <ul className="v2-human-list">
        {value.filter(meaningful).map((item, index) => (
          <li key={index}>
            <HumanFields value={item} />
          </li>
        ))}
      </ul>
    );
  return (
    <div className="v2-human-fields">
      {Object.entries(value)
        .filter(
          ([key, item]) =>
            !hidden.has(key) &&
            meaningful(item) &&
            (label(key) !== key ||
              [
                "description",
                "notes",
                "nom",
                "name",
                "effet",
                "effets",
                "global",
                "valeur"
              ].includes(key))
        )
        .map(([key, item]) => (
          <div key={key}>
            {!["description", "nom", "name"].includes(key) && (
              <small>{label(key)} </small>
            )}
            <HumanFields value={item} />
          </div>
        ))}
    </div>
  );
}
export function DefenseSummary({ creature }: { creature: CardenveilCreature }) {
  const npc = creature.npcDefinition;
  const source = npc?.defense;
  const entries = source
    ? [
        ["Résistances majeures", source.resistancesMajeures],
        ["Résistances mineures", source.resistancesMineures],
        ["Immunités", source.immunites],
        ["Immunités aux conditions", source.immunitesConditions],
        ["Vulnérabilités majeures", source.vulnerabilitesMajeures],
        ["Vulnérabilités mineures", source.vulnerabilitesMineures]
      ]
    : [
        ["Résistances", creature.combat.resistances],
        ["Résistances majeures", creature.combat.majorResistances],
        ["Résistances mineures", creature.combat.minorResistances],
        ["Immunités", creature.combat.immunities],
        ["Vulnérabilités", creature.combat.vulnerabilities]
      ];
  if (!entries.some(([, value]) => meaningful(value))) return null;
  return (
    <div className="v2-defenses">
      {entries
        .filter(([, value]) => meaningful(value))
        .map(([label, value]) => (
          <div key={String(label)}>
            <b>{String(label)} : </b>
            <HumanFields value={value} />
          </div>
        ))}
    </div>
  );
}
