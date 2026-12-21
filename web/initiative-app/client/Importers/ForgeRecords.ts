// Fiches de la Forge du site (/forge/), lues dans la base IndexedDB du navigateur : même origine,
// donc l'Initiative voit les personnages et PNJ créés dans la Forge (ou reçus de ChatGPT).
import { ListingMeta } from "../../common/Listable";

const DB_NAME = "cardenveil-forge-v1";
const STORE = "characters";

export interface ForgeRecord {
  id: string;
  kind?: "character" | "creature";
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  origin?: { type?: string };
  sheet: Record<string, any>;
}

/** Copies of published sheets stay out, unless they were modified in the Forge. */
export function isOwnForgeRecord(record: ForgeRecord): boolean {
  if (!record?.sheet) return false;
  if (record.origin?.type !== "site") return true;
  return Boolean(record.updatedAt && record.createdAt && record.updatedAt > record.createdAt);
}

export function listForgeRecords(
  indexedDB: IDBFactory | undefined = globalThis.indexedDB
): Promise<ForgeRecord[]> {
  if (!indexedDB) return Promise.resolve([]);
  return new Promise(resolve => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onerror = () => resolve([]);
    request.onsuccess = () => {
      const database = request.result;
      try {
        const all = database
          .transaction(STORE, "readonly")
          .objectStore(STORE)
          .getAll();
        all.onsuccess = () => {
          database.close();
          resolve((all.result as ForgeRecord[]).filter(isOwnForgeRecord));
        };
        all.onerror = () => {
          database.close();
          resolve([]);
        };
      } catch {
        database.close();
        resolve([]);
      }
    };
  });
}

const plainName = (record: ForgeRecord) =>
  String(record.sheet?.identity?.nom || "").trim() ||
  (record.kind === "creature" ? "Créature sans nom" : "Personnage sans nom");

/**
 * Library listings for Forge records. The sheet is served from a blob: URL so the normal
 * "server" listing path loads and converts it on demand.
 */
export function forgeListings(records: ForgeRecord[]): ListingMeta[] {
  return records.map(record => {
    const identity = record.sheet?.identity ?? {};
    const level = identity.niveau != null ? String(identity.niveau) : undefined;
    return {
      Id: `forge-${record.id}`,
      Name: plainName(record),
      Path: "Forge",
      Link: URL.createObjectURL(
        new Blob([JSON.stringify(record.sheet)], { type: "application/json" })
      ),
      SearchHint: [plainName(record), identity.race, identity.typeCreature, "forge"]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase(),
      FilterDimensions: {
        Level: level,
        Source: "Forge",
        Type: record.kind === "creature" ? identity.typeCreature || "PNJ" : "Personnage"
      },
      LastUpdateMs: Date.parse(record.updatedAt || "") || 0
    };
  });
}
