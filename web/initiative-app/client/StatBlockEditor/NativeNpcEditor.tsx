import * as React from "react";
import { FormikProps } from "formik";
import { normalizeNpc } from "../../common/CardenveilNpc";
import { DefinitionEditor } from "../Components/StructuredData";

export function NativeNpcEditor({ api, instance=false }: { api: FormikProps<any>; instance?:boolean }) {
  const json =
    api.values.StatBlockJSON ??
    JSON.stringify(api.values.Cardenveil.npcDefinition, null, 2);
  let message: string;
  try {
    const result = normalizeNpc(JSON.parse(json));
    message =
      result.warnings
        .map(warning => `${warning.path} : ${warning.message}`)
        .join("\n") ||
      "";
  } catch (error) {
    message = `JSON invalide : ${error.message}`;
  }
  const download = () => {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cardenveil-npc.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="c-native-editor">
      <h3>{instance?"Modifier cette instance":"Modifier le modèle"}</h3>
      <DefinitionEditor compact={instance}
        json={json}
        onChange={value => api.setFieldValue("StatBlockJSON", value)}
      />
      <p role="status">{message}</p>
      <button type="button" onClick={download}>
        Exporter le JSON natif
      </button>
    </section>
  );
}
