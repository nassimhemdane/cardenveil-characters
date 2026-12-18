import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { LibrariesContext } from "../Library/Libraries";
import { PersistentCharacter } from "../../common/PersistentCharacter";
import { CardenveilCharacterToStatBlock } from "../Importers/CardenveilCharacterImporter";
import { loadAtelier } from "./AtelierWidget";

export function AtelierCharacters({ tracker }: { tracker: TrackerViewModel }) {
  const libraries = React.useContext(LibrariesContext);
  const [characters, setCharacters] = React.useState<any[]>([]);
  const [search, setSearch] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const loaded = React.useRef(false);
  async function load() {
    setBusy(true);
    try {
      const response = await fetch("/data/characters.json");
      if (!response.ok) throw new Error("Catalogue de l’atelier indisponible.");
      const data = await response.json();
      if (!Array.isArray(data))
        throw new Error("Catalogue de personnages invalide.");
      let local = null;
      try {
        local = await (await loadAtelier()).localCharacter();
      } catch {
        setMessage("Catalogue chargé. Fiche locale de l’atelier indisponible.");
      }
      setCharacters([
        ...data,
        ...(local?.identity?.nom
          ? [{ ...local, id: "atelier-local", _local: true }]
          : [])
      ]);
      loaded.current = true;
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function importAll() {
    setBusy(true);
    try {
      const existing = libraries.PersistentCharacters.GetAllListings().filter(
        item => item.Origin !== "server"
      );
      let count = 0;
      const knownIds = new Set(existing.map(item => item.Meta().Id));
      const knownNames = new Set(existing.map(item => item.Meta().Name));
      // Reimport never replaces a locally edited character.
      for (const source of [...characters].sort(
        (a, b) => Number(!!b._local) - Number(!!a._local)
      )) {
        const character = toCharacter(source);
        character.Path = "Cardenveil";
        if (knownIds.has(character.Id) || knownNames.has(character.Name))
          continue;
        await libraries.PersistentCharacters.SaveNewListing(character);
        knownIds.add(character.Id);
        knownNames.add(character.Name);
        count++;
      }
      setMessage(
        `${count} personnage(s) importé(s). Les fiches locales déjà présentes sont conservées.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function add(source: any) {
    setBusy(true);
    try {
      let character = toCharacter(source);
      let listing = libraries.PersistentCharacters.GetAllListings().find(
        item =>
          item.Origin !== "server" &&
          (item.Meta().Id === character.Id ||
            item.Meta().Name === character.Name)
      );
      if (listing) {
        const saved = await listing.GetAsyncWithUpdatedId(value => value);
        if (!saved) throw new Error("Impossible de charger la fiche locale.");
        character = saved;
      } else
        listing =
          await libraries.PersistentCharacters.SaveNewListing(character);
      const target = listing;
      let pendingSave = Promise.resolve();
      const added = tracker.Encounter.AddCombatantFromPersistentCharacter(
        character,
        (_id, updates) => {
          pendingSave = pendingSave
            .catch(() => {})
            .then(async () => {
              const saved = await target.GetAsyncWithUpdatedId(value => value);
              character = { ...(saved || character), ...updates };
              await libraries.PersistentCharacters.SaveEditedListing(
                target,
                character
              );
            });
          pendingSave.catch(error =>
            setMessage(`Sauvegarde du personnage impossible : ${error.message}`)
          );
        }
      );
      setMessage(
        added
          ? `${character.Name} ajouté au combat.`
          : `${character.Name} est déjà dans le combat.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="c-atelier-characters"
      onToggle={event => {
        if (
          (event.currentTarget as HTMLDetailsElement).open &&
          !loaded.current &&
          !busy
        )
          load();
      }}
    >
      <summary>Personnages de l’atelier</summary>
      <div className="c-character-tools">
        <input
          aria-label="Rechercher un personnage de l’atelier"
          placeholder="Rechercher un personnage…"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
        <button type="button" disabled={busy} onClick={load}>
          Actualiser
        </button>
        <button
          type="button"
          disabled={busy || !characters.length}
          onClick={importAll}
        >
          Importer tous les personnages
        </button>
      </div>
      <div className="c-character-catalogue">
        {characters
          .filter(source =>
            String(source.identity?.nom || "")
              .toLocaleLowerCase()
              .includes(search.toLocaleLowerCase())
          )
          .map((source, index) => (
            <div key={`${source.id}-${index}`}>
              <span>
                <b>{source.identity?.nom || "Sans nom"}</b>
                <small>
                  {source._local ? "Fiche locale · " : ""}
                  {source.identity?.race || ""}
                </small>
              </span>
              <button type="button" disabled={busy} onClick={() => add(source)}>
                Ajouter au combat
              </button>
            </div>
          ))}
      </div>
      {busy && <p role="status">Chargement…</p>}
      {message && <p role="status">{message}</p>}
    </details>
  );
}

function cleanSource(source: any) {
  const { _local, ...sheet } = source;
  return sheet;
}

function toCharacter(source: any) {
  const block = CardenveilCharacterToStatBlock(cleanSource(source));
  return {
    ...PersistentCharacter.Initialize(block),
    Path: "Cardenveil",
    CurrentHP: block.Cardenveil.combat.hp.current
  };
}
