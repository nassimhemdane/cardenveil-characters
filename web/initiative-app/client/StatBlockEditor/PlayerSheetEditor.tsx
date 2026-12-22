import * as React from "react";
import { FormikProps } from "formik";
import { StatBlock } from "../../common/StatBlock";
import { DefinitionEditor } from "../Components/StructuredData";
import { CardenveilCharacterToStatBlock } from "../Importers/CardenveilCharacterImporter";

/** A PJ is edited through its own rpsheet, like a PNJ through its native definition. */
export const isPlayerSheet = (block?: StatBlock) =>
  !!block?.Cardenveil?.sourceCharacter && !block.Cardenveil.npcDefinition;

export const playerSheetJSON = (block: StatBlock) =>
  JSON.stringify(block.Cardenveil.sourceCharacter, null, 2);

/** Rebuilds the combatant from the edited rpsheet. */
export function parsePlayerSheet(json: string): StatBlock {
  const source = JSON.parse(json.replace(/^\uFEFF/, ""));
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new Error("La fiche doit être un objet JSON.");
  const block = CardenveilCharacterToStatBlock(source);
  if (!block.Cardenveil || block.Cardenveil.npcDefinition)
    throw new Error("Cette fiche n'est pas une fiche de personnage.");
  return block;
}

export function PlayerSheetEditor({
  api,
  instance = false
}: {
  api: FormikProps<any>;
  instance?: boolean;
}) {
  const json = api.values.CharacterJSON;
  let message = "";
  try {
    parsePlayerSheet(json);
  } catch (error) {
    message = `Fiche invalide : ${error.message}`;
  }
  return (
    <section className="c-native-editor">
      <h3>{instance ? "Modifier cette instance" : "Modifier le modèle"}</h3>
      <DefinitionEditor
        compact={instance}
        json={json}
        onChange={value => api.setFieldValue("CharacterJSON", value)}
      />
      <p role="status">{message}</p>
    </section>
  );
}
