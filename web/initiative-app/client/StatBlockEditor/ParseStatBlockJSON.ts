import { isNpcSource } from "../../common/CardenveilNpc";
import { StatBlock } from "../../common/StatBlock";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";

/** Both the original statblock JSON and a native PNJ definition are editable. */
export function parseStatBlockJSON(
  json: string,
  nativeDefinition = false
): StatBlock {
  const source = JSON.parse(json.replace(/^\uFEFF/, ""));
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new Error(
      "Une fiche doit être un objet JSON, pas une liste ou une valeur isolée."
    );
  }
  const nativeFields = [
    "identity",
    "stats",
    "derived",
    "resources",
    "capacities",
    "weapons"
  ];
  const originalStatBlock =
    "Cardenveil" in source || "HP" in source || "Name" in source;
  const partialNpc =
    source.templateId == null &&
    !originalStatBlock &&
    (nativeDefinition || nativeFields.some(key => key in source));
  return isNpcSource(source) || partialNpc ? NpcToStatBlock(source) : source;
}
