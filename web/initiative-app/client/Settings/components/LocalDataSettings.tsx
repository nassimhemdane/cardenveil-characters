import { saveAs } from "browser-filesaver";
import * as React from "react";
import { Button } from "../../Components/Button";
import { LegacySynchronousLocalStore } from "../../Utility/LegacySynchronousLocalStore";
import { Store } from "../../Utility/Store";
import { FileUploadButton } from "./FileUploadButton";
import { ImportCardenveilCharactersFile } from "../../Importers/CardenveilCharacterImporter";
import * as JSZip from "jszip";

export class LocalDataSettings extends React.Component {
  public render() {
    return (
      <>
        <h3>Données locales</h3>
        <div className="c-button-with-label"><span>Importer des PNJ Cardenveil (JSON partiel ou ZIP)</span><FileUploadButton acceptFileType=".json,.zip" fontAwesomeIcon="file-import" handleFile={this.importCardenveilNpcs} /></div>
        <div className="c-button-with-label">
          <span>Importer une fiche Cardenveil, characters.json ou une archive ZIP</span>
          <FileUploadButton
            acceptFileType=".json,.zip"
            fontAwesomeIcon="users"
            handleFile={this.importCardenveilCharacters}
          />
        </div>
        <div className="c-button-with-label">
          <span>Exporter toutes les données en JSON versionné</span>
          <Button fontAwesomeIcon="file-archive" onClick={this.exportData} />
        </div>
        <div className="c-button-with-label">
          <span>Exporter une archive ZIP autonome, images incluses</span>
          <Button fontAwesomeIcon="file-archive" onClick={this.exportArchive} />
        </div>
        <div className="c-button-with-label">
          <span>Restaurer une archive Cardenveil Encounters ZIP</span>
          <FileUploadButton acceptFileType=".zip" fontAwesomeIcon="recycle" handleFile={this.importEncounterArchive} />
        </div>
        <div className="c-button-with-label">
          <span>Replace your user data by uploading a JSON file</span>
          <FileUploadButton
            acceptFileType=".json"
            fontAwesomeIcon="recycle"
            handleFile={this.importDataAndReplace}
          />
        </div>
        <div className="c-button-with-label">
          <span>
            Import characters, statblocks, encounters and spells from a JSON
            file
          </span>
          <FileUploadButton
            acceptFileType=".json"
            fontAwesomeIcon="upload"
            handleFile={this.importDataAndAdd}
          />
        </div>
        <div className="c-button-with-label">
          <span>Import statblocks and spells from DnDAppFile</span>
          <FileUploadButton
            acceptFileType=".xml"
            fontAwesomeIcon="code"
            handleFile={this.importDndAppFile}
          />
        </div>
        <div className="c-button-with-label">
          <span>Clear all local data</span>
          <Button
            fontAwesomeIcon="trash"
            onClick={this.confirmClearLocalData}
          />
        </div>
      </>
    );
  }

  private exportData = async () => {
    const asyncKeys = await Store.GetAllKeyPairs();
    const blob = LegacySynchronousLocalStore.ExportAll({
      "$cardenveil.schema": "cardenveil-encounters",
      "$cardenveil.version": 1,
      ...asyncKeys
    });
    saveAs(blob, "cardenveil-encounters-v1.json");
  };

  private exportArchive = async () => {
    const asyncKeys = await Store.GetAllKeyPairs();
    const payload = { ...localStorage, "$cardenveil.schema": "cardenveil-encounters", "$cardenveil.version": 1,
      exportedAt: new Date().toISOString(), ...asyncKeys };
    const zip = new JSZip();
    zip.file("cardenveil-encounters.json", JSON.stringify(payload, null, 2));
    zip.file("README.txt", "Archive autonome Cardenveil Encounters v1. Les images de fiches sont conservées dans le JSON sous forme de data URLs.\n");
    saveAs(await zip.generateAsync({ type: "blob" }), "cardenveil-encounters-v1.zip");
  };

  private importEncounterArchive = async (file: File) => {
    try {
      const zip = await JSZip.loadAsync(file);
      const entry = zip.file("cardenveil-encounters.json");
      if (!entry) throw new Error("cardenveil-encounters.json est absent.");
      const json = await entry.async("string");
      const payload = JSON.parse(json);
      if (payload["$cardenveil.schema"] !== "cardenveil-encounters") throw new Error("Schéma d'archive inconnu.");
      const jsonFile = new File([json], "cardenveil-encounters.json", { type: "application/json" });
      await Store.ImportAll(jsonFile);
      Object.keys(payload).filter(key => key.startsWith("ImprovedInitiative."))
        .forEach(key => localStorage.setItem(key, payload[key]));
      location.reload();
    } catch (error) {
      alert(`Restauration impossible : ${error}`);
    }
  };

  private importDataAndReplace = async (file: File) => {
    if (
      confirm(
        `Replace your Improved Initiative data with imported ${file.name} and reload?`
      )
    ) {
      await Store.DeleteAll();
      await Store.ImportAll(file);
      LegacySynchronousLocalStore.ImportAllAndReplace(file);
      location.reload();
    }
  };

  private importDataAndAdd = async (file: File) => {
    if (
      confirm(`Import all statblocks and spells in ${file.name} and reload?`)
    ) {
      await Store.ImportAll(file);
      LegacySynchronousLocalStore.ImportAll(file);
      location.reload();
    }
  };

  private importDndAppFile = (file: File) => {
    Store.ImportFromDnDAppFile(file);
  };

  private importCardenveilNpcs = async (file: File) => {
    try { const count = await ImportCardenveilCharactersFile(file, "npc"); alert(`${count} PNJ importé(s) dans Créatures → PNJ Cardenveil.`); location.reload(); }
    catch (error) { alert(`Import PNJ impossible : ${error}`); }
  };

  private importCardenveilCharacters = async (file: File) => {
    try {
      const count = await ImportCardenveilCharactersFile(file);
      alert(`${count} personnage${count > 1 ? "s" : ""} Cardenveil importé${count > 1 ? "s" : ""}.`);
      location.reload();
    } catch (error) {
      alert(`Import Cardenveil impossible : ${error}`);
    }
  };

  private confirmClearLocalData = async () => {
    const promptText =
      "To clear all of your saved player characters, statblocks, encounters, and settings, enter DELETE.";
    if (prompt(promptText) == "DELETE") {
      await Store.DeleteAll();
      LegacySynchronousLocalStore.DeleteAll();
      location.reload();
    }
  };
}
