import * as React from "react";
import { CardenveilCreature } from "../../common/CardenveilCreature";
export const humanoidTypes = ["humanoide", "humanoïde", "humanoid", "humain"];
export function CombatantPortrait({
  creature,
  image
}: {
  creature?: CardenveilCreature;
  image?: string;
}) {
  image=image||creature?.identity.portrait||(creature?.sourceCharacter as any)?.portrait;
  const type = String(
    creature?.npcDefinition?.identity?.typeCreature ||
      creature?.identity.type ||
      ""
  ).toLocaleLowerCase();
  const humanoid = humanoidTypes.some(value => type.includes(value));
  const tier = creature?.npcDefinition?.identity?.tier;
  // Remote illustrations (bestiary) may be unreachable offline: fall back to the local icon.
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [image]);
  return (
    <span
      className={`v2-portrait tier-${tier || 0}`}
      aria-label={
        creature?.playerCharacter
          ? "Personnage joueur"
          : `PNJ ${humanoid ? "humanoïde" : "bête"}${
              tier ? ` · rang ${tier}` : ""
            }`
      }
    >
      {image && !failed ? (
        <img src={image} alt="" onError={() => setFailed(true)} />
      ) : (
        <>
          <i
            className={`fas ${
              creature?.playerCharacter
                ? "fa-user"
                : humanoid
                ? "fa-user-shield"
                : "fa-paw"
            }`}
            aria-hidden="true"
          />
          {tier && <small>{tier}</small>}
        </>
      )}
    </span>
  );
}
