import { Field, Form, Formik, FormikProps } from "formik";
import * as _ from "lodash";
import * as moment from "moment";

import * as React from "react";
import { Listable } from "../../common/Listable";
import { StatBlock } from "../../common/StatBlock";
import { probablyUniqueString } from "../../common/Toolbox";
import { Button, SubmitButton } from "../Components/Button";
import { Listing } from "../Library/Listing";
import { ConvertStringsToNumbersWhereNeeded } from "./ConvertStringsToNumbersWhereNeeded";
import { EnumToggle } from "./EnumToggle";
import { IdentityFields } from "./components/IdentityFields";
import {
  abilityScoreField,
  getAnonymizedStatBlockJSON,
  DescriptionField,
  InitiativeField,
  KeywordFields,
  NameAndModifierFields,
  PowerFields,
  ValueAndNotesField
} from "./components/StatBlockEditorFields";
import { TextField } from "./components/TextField";
import { SettingsContext } from "../Settings/SettingsContext";
import { CardenveilCreatureEditor } from "./CardenveilCreatureEditor";
import { NormalizeCardenveilCreature } from "../../common/CardenveilCreature";
import { NativeNpcEditor } from "./NativeNpcEditor";
import { parseStatBlockJSON } from "./ParseStatBlockJSON";
import { Settings } from "../../common/Settings";
import { DefinitionEditor, PasteSheet } from "../Components/StructuredData";
import {
  isPlayerSheet,
  parsePlayerSheet,
  playerSheetJSON,
  PlayerSheetEditor
} from "./PlayerSheetEditor";

export type StatBlockEditorTarget =
  | "library"
  | "combatant"
  | "persistentcharacter";

export interface StatBlockEditorProps {
  statBlock: StatBlock;
  onSave: (statBlock: StatBlock) => void;
  onDelete?: () => void;
  onSaveAsCopy?: (statBlock: StatBlock) => void;
  onSaveAsCharacter?: (statBlock: StatBlock) => void;
  onClose: () => void;
  editorTarget: StatBlockEditorTarget;
  currentListings?: Listing<Listable>[];
}

interface StatBlockEditorState {
  editorMode: "standard" | "json";
  renderError?: string;
}

export class StatBlockEditor extends React.Component<
  StatBlockEditorProps,
  StatBlockEditorState
> {
  constructor(props) {
    super(props);
    this.state = { editorMode: "standard" };
  }

  public componentDidCatch(error, info) {
    this.setState({
      editorMode: "json",
      renderError: error.toString()
    });
  }

  public render() {
    if (!this.props.statBlock) {
      return null;
    }

    const header =
      {
        combatant: "Modifier cette instance",
        library: "Modifier le modèle",
        persistentcharacter: "Modifier le personnage"
      }[this.props.editorTarget] || "Edit StatBlock";

    const buttons = (
      <>
        <Button
          onClick={this.close}
          fontAwesomeIcon="times"
          tooltip="Close Editor"
        />
        {this.props.onDelete && (
          <Button
            onClick={this.delete}
            fontAwesomeIcon="trash"
            tooltip="Delete StatBlock"
          />
        )}
        <SubmitButton fontAwesomeIcon="save" ariaLabel="Enregistrer la fiche" tooltip="Enregistrer" />
      </>
    );

    return (
      <SettingsContext.Consumer>
        {settings => {
          const customFields = settings.StatBlock.CustomFields.map(
            fieldSetting => {
              const existingField = this.props.statBlock.CustomFields?.find(
                f => f.Name === fieldSetting.name
              );
              return (
                existingField || {
                  Name: fieldSetting.name,
                  Content: fieldSetting.defaultValue
                }
              );
            }
          );

          const initialValues = {
            ...this.props.statBlock,
            CustomFields: customFields,
            StatBlockJSON: this.props.statBlock.Cardenveil?.npcDefinition
              ? JSON.stringify(
                  this.props.statBlock.Cardenveil.npcDefinition,
                  null,
                  2
                )
              : getAnonymizedStatBlockJSON(this.props.statBlock),
            CharacterJSON: isPlayerSheet(this.props.statBlock)
              ? playerSheetJSON(this.props.statBlock)
              : undefined
          };

          return (
            <Formik
              onSubmit={this.saveAndClose}
              initialValues={initialValues}
              validate={this.validate}
              validateOnBlur
            >
              {api => (
                <Form
                  className="c-statblock-editor"
                  autoComplete="false"
                  translate="no"
                >
                  <div className="c-statblock-editor__title-row">
                    <h2 className="c-statblock-editor__title">{header}</h2>
                    {buttons}
                  </div>
                  {this.props.editorTarget === "combatant" && api.values.Cardenveil
                    ? (!api.values.Cardenveil.npcDefinition && api.values.CharacterJSON == null && <TextField label="Nom" fieldName="Name" />)
                    : <div className="c-statblock-editor__identity">
                    <IdentityFields
                      formApi={api}
                      allowFolder={
                        this.props.editorTarget === "library" ||
                        this.props.editorTarget === "persistentcharacter"
                      }
                      allowSaveAsCopy={this.props.onSaveAsCopy !== undefined}
                      allowSaveAsCharacter={
                        this.props.onSaveAsCharacter !== undefined
                      }
                      currentListings={this.props.currentListings}
                      setEditorMode={(editorMode: "standard" | "json") =>
                        this.setEditorMode(editorMode, api)
                      }
                    />
                  </div>}
                  {this.state.editorMode == "standard"
                    ? this.fieldEditor(api, settings)
                    : this.jsonEditor(api)}
                  <div className="c-statblock-editor__buttons">{buttons}</div>
                </Form>
              )}
            </Formik>
          );
        }}
      </SettingsContext.Consumer>
    );
  }

  private fieldEditor = (api: FormikProps<any>, settings: Settings) => {
    if (api.values.Cardenveil?.npcDefinition)
      return <NativeNpcEditor api={api} instance={this.props.editorTarget==="combatant"} />;
    if (api.values.CharacterJSON != null)
      return <PlayerSheetEditor api={api} instance={this.props.editorTarget==="combatant"} />;
    if (api.values.Cardenveil) {
      return <><PasteSheet onImport={value=>{
 const parsed=parseStatBlockJSON(value,false);
 api.setValues({...api.values,...parsed,Id:api.values.Id,Path:api.values.Path,StatBlockJSON:value});
 }}/><CardenveilCreatureEditor api={api} /></>;
    }
    return (
      <>
        <div className="c-statblock-editor__headers">
          <TextField label="Portrait URL" fieldName="ImageURL" />
          {api.errors.ImageURL && (
            <p className="c-statblock-editor__error">{api.errors.ImageURL}</p>
          )}
          <TextField label="Source" fieldName="Source" />
          <TextField label="Type" fieldName="Type" />
          {this.props.editorTarget == "persistentcharacter" && (
            <EnumToggle
              labelsByOption={{
                "": "Non Player Character",
                player: "Player Character"
              }}
              fieldName="Player"
            />
          )}
        </div>
        <div className="c-statblock-editor__stats">
          <TextField
            label={
              this.props.statBlock.Player == "player" ? "Level" : "Challenge"
            }
            fieldName="Challenge"
          />
          <ValueAndNotesField label="Hit Points" fieldName="HP" />
          <ValueAndNotesField label="Armure" fieldName="AC" />
          <InitiativeField />
        </div>
        <div className="c-statblock-editor__abilityscores">
          {StatBlock.AbilityNames.map(abilityScoreField)}
        </div>
        {settings.StatBlock.CustomFields.length > 0 && (
          <div className="c-statblock-editor__custom-fields">
            <h2>Custom Fields</h2>
            {settings.StatBlock.CustomFields.map(fieldSetting => {
              const fieldIndex = api.values.CustomFields?.findIndex(
                f => f.Name === fieldSetting.name
              );
              return (
                <TextField
                  key={fieldSetting.name}
                  label={fieldSetting.name}
                  fieldName={`CustomFields[${fieldIndex}].Content`}
                />
              );
            })}
          </div>
        )}
        <div className="c-statblock-editor__saves">
          <NameAndModifierFields api={api} modifierType="Saves" />
        </div>
        <div className="c-statblock-editor__skills">
          <NameAndModifierFields api={api} modifierType="Skills" />
        </div>
        {[
          "Speed",
          "Senses",
          "DamageVulnerabilities",
          "DamageResistances",
          "DamageImmunities",
          "ConditionImmunities",
          "Languages"
        ].map(keywordType => (
          <div key={keywordType} className="c-statblock-editor__keywords">
            <KeywordFields api={api} keywordType={keywordType} />
          </div>
        ))}
        {[
          "Traits",
          "Actions",
          "BonusActions",
          "Reactions",
          "LegendaryActions",
          "MythicActions"
        ].map(powerType => (
          <div key={powerType} className="c-statblock-editor__powers">
            <PowerFields api={api} powerType={powerType} />
          </div>
        ))}
        <DescriptionField />
      </>
    );
  };

  private jsonEditor = api => (
    <div className="c-statblock-editor__json-section">
      <p>
        Collez une définition <code>cardenveil-npc</code> ou un statblock
        Improved Initiative. Pour un PNJ natif, le nom vient de{" "}
        <code>identity.nom</code>.
      </p>
      {this.state.renderError && (
        <p className="c-statblock-editor__error">
          There was a problem with your statblock JSON, falling back to JSON
          editor.
        </p>
      )}
      {api.errors.JSONParseError && (
        <p className="c-statblock-editor__error">{api.errors.JSONParseError}</p>
      )}
      <DefinitionEditor
        json={api.values.StatBlockJSON}
        onChange={value => api.setFieldValue("StatBlockJSON", value)}
      />
    </div>
  );

  private setEditorMode = (
    editorMode: "standard" | "json",
    api: FormikProps<any>
  ) => {
    if (editorMode === "standard" && this.state.editorMode === "json") {
      try {
        const parsed = parseStatBlockJSON(
          api.values.StatBlockJSON,
          !!api.values.Cardenveil?.npcDefinition
        );
        api.setValues({
          ...api.values,
          ...parsed,
          Id: api.values.Id,
          Path: api.values.Path,
          StatBlockJSON: api.values.StatBlockJSON
        });
      } catch (error) {
        api.setFieldError("JSONParseError", error.message);
        return;
      }
    }
    this.setState({ editorMode });
  };

  private saveAndClose = submittedValues => {
    const {
      SaveAs,
      SaveAsCharacter,
      StatBlockJSON,
      NativeNpcJSON,
      CharacterJSON,
      ...submittedStatBlock
    } = submittedValues;

    let statBlockFromActiveEditor: StatBlock;
    // The rpsheet of a PJ is the source: its name comes from identity.nom in combat.
    const fromPlayerSheet =
      this.state.editorMode == "standard" &&
      CharacterJSON != null &&
      !submittedStatBlock.Cardenveil?.npcDefinition;
    if (fromPlayerSheet) {
      statBlockFromActiveEditor = parsePlayerSheet(CharacterJSON);
      statBlockFromActiveEditor.Cardenveil.library =
        submittedStatBlock.Cardenveil?.library;
    } else if (this.state.editorMode == "standard") {
      statBlockFromActiveEditor = submittedStatBlock.Cardenveil?.npcDefinition
        ? parseStatBlockJSON(StatBlockJSON, true)
        : submittedStatBlock;
    } else {
      statBlockFromActiveEditor = parseStatBlockJSON(
        StatBlockJSON,
        !!submittedStatBlock.Cardenveil?.npcDefinition
      );
    }

    const editedStatBlock: StatBlock = {
      ...StatBlock.Default(),
      ...statBlockFromActiveEditor,
      Id: submittedStatBlock.Id,
      Name:
        statBlockFromActiveEditor.Cardenveil?.npcDefinition ||
        (fromPlayerSheet && this.props.editorTarget === "combatant")
        ? statBlockFromActiveEditor.Name
        : submittedStatBlock.Name,
      Path: submittedStatBlock.Path,
      Version: process.env.VERSION || "unknown"
    };

    const saveAsNew = !!(
      (SaveAsCharacter && this.props.onSaveAsCharacter) ||
      (SaveAs && this.props.onSaveAsCopy)
    );
    if (saveAsNew) editedStatBlock.Id = probablyUniqueString();

    if (!editedStatBlock.Cardenveil?.npcDefinition)
      ConvertStringsToNumbersWhereNeeded(editedStatBlock);
    if (editedStatBlock.Cardenveil) {
      editedStatBlock.Cardenveil.identity.name = editedStatBlock.Name;
      NormalizeCardenveilCreature(editedStatBlock.Cardenveil);
      editedStatBlock.HP.Value = editedStatBlock.Cardenveil.combat.hp.maximum;
      editedStatBlock.AC.Value = editedStatBlock.Cardenveil.combat.passiveArmor;
      editedStatBlock.InitiativeModifier =
        editedStatBlock.Cardenveil.combat.initiative;
      const previous = this.props.statBlock.Cardenveil;
      const previousVersion = previous?.library?.version || 0;
      const now = new Date().toISOString();
      const previousSnapshot = previous
        ? (() => {
            const { library, sourceCharacter, ...snapshot } = previous;
            return { version: previousVersion, savedAt: now, snapshot };
          })()
        : null;
      editedStatBlock.Cardenveil.library = saveAsNew
        ? {
            version: 1,
            isTemplate: editedStatBlock.Cardenveil.library?.isTemplate || false,
            lineageId: editedStatBlock.Id,
            updatedAt: now,
            basedOnLineageId:
              previous?.library?.lineageId || previous?.identity.name,
            basedOnVersion: previousVersion || undefined,
            revisions: []
          }
        : {
            version: previousVersion + 1,
            isTemplate: editedStatBlock.Cardenveil.library?.isTemplate || false,
            lineageId: previous?.library?.lineageId || editedStatBlock.Id,
            updatedAt: now,
            basedOnLineageId: previous?.library?.basedOnLineageId,
            basedOnVersion: previous?.library?.basedOnVersion,
            revisions: [
              ...(previous?.library?.revisions || []),
              ...(previousSnapshot && previousVersion ? [previousSnapshot] : [])
            ].slice(-10)
          };
    }

    if (SaveAsCharacter && this.props.onSaveAsCharacter) {
      this.props.onSaveAsCharacter(editedStatBlock);
    } else if (SaveAs && this.props.onSaveAsCopy) {
      this.props.onSaveAsCopy(editedStatBlock);
    } else {
      this.props.onSave(editedStatBlock);
    }

    this.props.onClose();
  };

  private close = () => {
    this.props.onClose();
  };

  private delete = () => {
    if (
      this.props.onDelete &&
      confirm(`Delete Statblock for ${this.props.statBlock.Name}?`)
    ) {
      this.props.onDelete();
      this.props.onClose();
    }
  };

  private willOverwriteStatBlock = _.memoize(
    (path: string, name: string) =>
      this.props.currentListings?.some(
        l => l.Meta().Path == path && l.Meta().Name == name
      ),
    (path: string, name: string) => JSON.stringify({ path, name })
  );

  private validate = async values => {
    const errors: any = {};
    let nativeBlock: StatBlock;
    if (this.state.editorMode === "json" || values.Cardenveil?.npcDefinition) {
      try {
        const parsed = parseStatBlockJSON(
          values.StatBlockJSON,
          !!values.Cardenveil?.npcDefinition
        );
        if (parsed.Cardenveil?.npcDefinition) nativeBlock = parsed;
      } catch (error) {
        errors.JSONParseError = error.message;
        return errors;
      }
    }

    if (
      this.state.editorMode === "standard" &&
      values.CharacterJSON != null &&
      !values.Cardenveil?.npcDefinition
    ) {
      try {
        const sheet = parsePlayerSheet(values.CharacterJSON);
        if (this.props.editorTarget === "combatant") nativeBlock = sheet;
      } catch (error) {
        errors.JSONParseError = error.message;
        return errors;
      }
    }

    const effectiveName = nativeBlock ? nativeBlock.Name : values.Name;
    if (_.isEmpty(effectiveName)) {
      errors.NameMissing = "Error: Name is required.";
    }

    if (!nativeBlock && !_.isEmpty(values.ImageURL) && values.CharacterJSON == null) {
      try {
        const url = new URL(values.ImageURL, window.location.href);
        // attempt to create img element and load it to see if it's valid
        await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(true);
          img.onerror = () => reject();
          img.src = url.toString();
        });
      } catch {
        errors.ImageURL = "Error: Portrait URL could not be loaded.";
      }
    }

    if (this.state.editorMode === "json") {
      try {
        JSON.parse(values.StatBlockJSON);
      } catch (e) {
        errors.JSONParseError = e.message;
      }
    }

    if (!values.SaveAs) {
      return errors;
    }

    const path = values.Path || "";
    const name = effectiveName || "";

    if (this.willOverwriteStatBlock(path, name)) {
      errors.PathAndName =
        "Error: This copy will overwrite an existing statblock. Please change the name or folder.";
    }

    return errors;
  };
}
