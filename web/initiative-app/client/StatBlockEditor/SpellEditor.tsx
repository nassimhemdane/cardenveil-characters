import * as React from "react";

import { Formik, Field, Form } from "formik";
import { Spell } from "../../common/Spell";
import { useState } from "react";
import { DefinitionEditor } from "../Components/StructuredData";
import { Button } from "../Components/Button";
import { ToggleButton } from "../Settings/components/Toggle";

export type SpellEditorProps = {
  spell: Spell;
  onSave: (newSpell: Spell) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

export function SpellEditor(props: SpellEditorProps) {
  const [editorMode, setEditorMode] = useState<"standard" | "json">("standard");
  const [json, setJson] = useState(JSON.stringify(props.spell));
  const [error, setError] = useState("");

  if (!props.spell) {
    return null;
  }

  const formValues = {
    ...props.spell,
    AllClasses: props.spell.Classes.join(", ")
  };

  return (
    <Formik
      onSubmit={submittedValues => {
        if (editorMode === "standard") {
          const { AllClasses, ...spell } = submittedValues;

          spell.Classes = AllClasses.split(",").map(c => c.trim());

          props.onSave(spell);
        }

        if (editorMode === "json") {
          let parsedSpellFromJSON;
          try {
            parsedSpellFromJSON = JSON.parse(json);
            if (
              !parsedSpellFromJSON ||
              typeof parsedSpellFromJSON !== "object" ||
              Array.isArray(parsedSpellFromJSON)
            )
              throw new Error();
          } catch {
            setError("Importer une fiche valide avant d’enregistrer.");
            return;
          }
          const updatedSpell = {
            ...Spell.Default(),
            ...parsedSpellFromJSON
          };
          props.onSave(updatedSpell);
        }

        props.onClose();
      }}
      initialValues={formValues}
    >
      {api => (
        <Form autoComplete="false" className="spell-editor" translate="no">
          <h2>Edit Spell</h2>
          <div className="editor-type">
            <label>Editor Mode: </label>
            <Button
              onClick={() => {
                if (editorMode === "json") {
                  try {
                    const parsed = JSON.parse(json);
                    if (
                      !parsed ||
                      typeof parsed !== "object" ||
                      Array.isArray(parsed)
                    )
                      throw new Error();
                    const next = { ...Spell.Default(), ...parsed };
                    api.setValues({
                      ...next,
                      AllClasses: next.Classes.join(", ")
                    });
                    setError("");
                  } catch {
                    setError("Importer une fiche valide.");
                    return;
                  }
                }
                setEditorMode("standard");
              }}
              text="Standard"
            />
            <Button
              onClick={() => {
                const { AllClasses, ...value } = api.values;
                setJson(
                  JSON.stringify({
                    ...value,
                    Classes: AllClasses.split(",").map(item => item.trim())
                  })
                );
                setEditorMode("json");
              }}
              text="Champs / Import"
            />
          </div>
          {editorMode === "standard" && <StandardEditor />}
          {error && <p role="alert">{error}</p>}
          {editorMode === "json" && (
            <DefinitionEditor json={json} onChange={setJson} />
          )}
          <div className="buttons">
            <Button
              tooltip="Cancel and revert spell"
              fontAwesomeIcon="times"
              onClick={props.onClose}
            />
            <Button
              tooltip="Delete spell"
              fontAwesomeIcon="trash"
              onClick={() => {
                if (confirm("Delete Spell?")) {
                  props.onDelete(props.spell.Id);
                  props.onClose();
                }
              }}
            />
            <Button
              type="submit"
              tooltip="Save changes to spell"
              fontAwesomeIcon="save"
            />
          </div>
        </Form>
      )}
    </Formik>
  );
}

function StandardEditor() {
  return (
    <div className="c-spell-editor-fields">
      <FieldRow label="Name" name="Name" />
      <FieldRow label="Source" name="Source" />
      <FieldRow label="Level" name="Level" />
      <FieldRow label="School" name="School" />
      <FieldRow label="Casting Time" name="CastingTime" />
      <label className="inline">
        <span className="c-spell-editor__label">Ritual</span>
        <ToggleButton fieldName="Ritual" />
      </label>
      <FieldRow label="Range" name="Range" />
      <FieldRow label="Components" name="Components" />
      <FieldRow label="Duration" name="Duration" />
      <FieldRow label="Classes" name="AllClasses" />
      <label className="c-spell-editor__label">Description</label>
      <Field component="textarea" name="Description" />
    </div>
  );
}

function FieldRow(props: { label: string; name: string }) {
  return (
    <label className="c-spell-editor__field">
      <span className="c-spell-editor__label">{props.label}</span>
      <div className="c-spell-editor__input">
        <Field
          type="text"
          className="notes"
          name={`${props.name}`}
          autoComplete="off"
        />
      </div>
    </label>
  );
}
