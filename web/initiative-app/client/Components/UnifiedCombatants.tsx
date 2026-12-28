import { useSubscription } from "../Combatant/linkComponentToObservables";
import { StatBlock } from "../../common/StatBlock";
import { PersistentCharacter } from "../../common/PersistentCharacter";
import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { LibrariesContext } from "../Library/Libraries";
import { DefinitionEditor } from "./StructuredData";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { LibraryReferencePanes } from "../Library/ReferencePane/LibraryReferencePanes";
/** Search ignores case and accents: « boite » finds « Dans la Boîte ». */
const plain = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

export function UnifiedCombatants({ tracker }: { tracker: TrackerViewModel }) {
  const members=useSubscription(tracker.Encounter.Combatants);
  const [quantity,setQuantity]=React.useState(1);
  const libraries = React.useContext(LibrariesContext);
  const [search, setSearch] = React.useState(""),
    [filter, setFilter] = React.useState("all"),
    [tab, setTab] = React.useState("add"),
    [error, setError] = React.useState(""),
    [json, setJson] = React.useState(
      '{"templateId":"cardenveil-npc","identity":{"nom":"Nouveau PNJ"}}'
    );
  // Sheets published since the page was opened: reload when the panel opens or the tab comes back.
  const refresh = React.useRef(libraries.RefreshPublished);
  refresh.current = libraries.RefreshPublished;
  React.useEffect(() => {
    let open = true;
    const reload = async () => {
      if (document.visibilityState === "hidden") return;
      const failed = await refresh.current();
      if (open && failed.length)
        setError(`Chargement impossible : ${failed.join(", ")}. Rouvrez ce panneau pour réessayer.`);
    };
    reload();
    document.addEventListener("visibilitychange", reload);
    return () => {
      open = false;
      document.removeEventListener("visibilitychange", reload);
    };
  }, []);
  const seen = new Set<string>();
  const rowKey = (entry: { kind: string; listing: { Origin: string; Meta: () => { Id: string } } }) =>
    `${entry.kind}:${entry.listing.Origin === "server" ? "site" : "local"}:${entry.listing.Meta().Id}`;
  const rows = [
    ...libraries.PersistentCharacters.GetAllListings().map(listing => ({
      listing,
      kind: "pj"
    })),
    ...libraries.StatBlocks.GetAllListings().map(listing => ({
      listing,
      kind: "npc"
    }))
  ].filter(entry => {
    // A local copy never hides the published sheet that has the same id.
    const key = rowKey(entry);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const add = async (entry: (typeof rows)[number]) => {
    try {
      const restore=tracker.Encounter.checkpoint();
      const loaded: any = await entry.listing.GetWithTemplate(
        (entry.kind === "pj"
          ? PersistentCharacter.Default()
          : StatBlock.Default()) as any
      );
      const block = JSON.parse(
        JSON.stringify(entry.kind === "pj" ? loaded.StatBlock : loaded)
      );
      if (block.Cardenveil && entry.kind === "pj")
        block.Cardenveil.combat.hp.current = loaded.CurrentHP;
      for(let copy=0;copy<quantity;copy++){
      const previous = new Set(
        tracker.Encounter.Combatants().map(item => item.Id)
      );
      tracker.Encounter.AddCombatantFromStatBlock(JSON.parse(JSON.stringify(block)));
      if (entry.kind === "pj") {
        const added = tracker.Encounter.Combatants().find(
          item => !previous.has(item.Id)
        );
        if (added) {
          added.CurrentHP(loaded.CurrentHP);
          added.TemporaryHP(block.Cardenveil?.combat.hp.temporary || 0);
        }
      }
      }
      tracker.EventLog.AddEvent(`Ajout · ${block.Name} × ${quantity}`,restore);
      setQuantity(1);
    } catch (reason) {
      setError(reason.message || String(reason));
    }
  };
  return (
    <section className="v2-library">
      <header>
        <b>Gestion du combat</b>
        <button
          type="button"
          aria-label="Fermer la gestion"
          onClick={() => tracker.LibrariesVisible(false)}
        >
          ×
        </button>
      </header>
      <nav>
        {[
          ["add", "Combattants"],
          ["players","PJs"],["create", "PNJs"],
          ["manage", "Rencontres & modèles"]
        ].map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={tab === key}
            onClick={() => {setTab(key);setError("");setFilter(key==="players"?"pj":key==="create"?"npc":"all");}}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab !== "manage" ? (
        <>
          {tab==="players" && <button type="button" onClick={async()=>{try{const listing=await tracker.LibrariesCommander.CreatePersistentCharacter();await tracker.LibrariesCommander.EditPersistentCharacterStatBlock(listing.Meta().Id);}catch(reason){setError(reason.message);}}}><i className="fas fa-plus"/> Créer un PJ</button>}
{tab==="add"&&<div className="v2-filters">
            {[
              ["all", "Tous"],
              ["pj", "PJ"],
              ["npc", "PNJ"]
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>}
          {tab==="create"&&<details className="initiative-create" open><summary><i className="fas fa-plus"/> Ajouter un PNJ</summary>          <button
            type="button"
            onClick={() =>
              tracker.LibrariesCommander.CreateAndEditStatBlock(
                libraries.StatBlocks
              )
            }
          >
            Créer une créature
          </button>
          <DefinitionEditor json={json} onChange={setJson} />
          <button
            type="button"
            onClick={() => {
              try {
                const block=NpcToStatBlock(JSON.parse(json));
                const restore=tracker.Encounter.checkpoint();
                for(let i=0;i<quantity;i++)tracker.Encounter.AddCombatantFromStatBlock(JSON.parse(JSON.stringify(block)));
                tracker.EventLog.AddEvent(`Ajout · ${block.Name} × ${quantity}`,restore);
                setQuantity(1);
              } catch (reason) {
                setError(reason.message);
              }
            }}
          >
            Ajouter au combat
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await libraries.StatBlocks.SaveNewListing(
                  NpcToStatBlock(JSON.parse(json))
                );
                setError("Modèle enregistré.");
              } catch (reason) {
                setError(reason.message);
              }
            }}
          >
            Enregistrer le modèle
          </button>
</details>}
          <div className="cv-search"><input
            aria-label="Rechercher un combattant"
            placeholder="Rechercher…"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
            <label>× <input aria-label="Nombre de copies" type="number" min="1" max="30" value={quantity}
              onChange={e=>setQuantity(Math.max(1,Math.min(30,Math.floor(+e.target.value))))}/></label>
          </div>
          <div className="v2-library-rows">
            {rows
              .filter(
                entry =>
                  (filter === "all" || entry.kind === filter) &&
                  plain(
                    `${entry.listing.Meta().Name} ${
                      entry.listing.Meta().SearchHint || ""
                    }`
                  ).includes(plain(search.trim()))
              )
              .map(entry => (
                <div key={rowKey(entry)}>
                  {(entry.listing.Meta() as any).ImageURL && <img className="initiative-thumb" loading="lazy" src={(entry.listing.Meta() as any).ImageURL} alt=""/>}
                  <span>
                    <b>{entry.listing.Meta().Name}</b>
                    <small>
                      {entry.listing.Meta().Path === "Forge"
                        ? `Ma Forge · ${entry.kind === "pj" ? "PJ" : "PNJ"}`
                        : entry.kind === "pj"
                        ? "Atelier · PJ"
                        : entry.listing.Meta().Path === "Bestiaire Cardenveil"
                        ? `Bestiaire · ${entry.listing.Meta().SearchHint || "PNJ"}`
                        : "Bibliothèque · PNJ"}
                    </small>
                  </span>
                  <small title="En combat">{members.filter(m=>m.StatBlock().Id===entry.listing.Meta().Id).length||""}</small>
                  <button
                    type="button"
                    aria-label={`Ajouter ${entry.listing.Meta().Name}`}
                    onClick={() => add(entry)}
                  >
                    +
                  </button>
                </div>
              ))}
          </div>
        </>
      ) : (
        <LibraryReferencePanes
          librariesCommander={tracker.LibrariesCommander}
          libraries={libraries}
        />
      )}
      <p role="status">{error}</p>
    </section>
  );
}
