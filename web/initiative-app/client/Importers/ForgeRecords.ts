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

/**
 * Forge records of this browser. The library only lists the user's own sheets (published copies are
 * already in the catalogue); `?forge=<id>` asks for one precise record, so it passes `{ all: true }`.
 */
export function listForgeRecords(
  indexedDB: IDBFactory | undefined = globalThis.indexedDB,
  { all = false }: { all?: boolean } = {}
): Promise<ForgeRecord[]> {
  if (!indexedDB) return Promise.resolve([]);
  const everything = all;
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
          const found = all.result as ForgeRecord[];
          resolve(everything ? found.filter(record => record?.sheet) : found.filter(isOwnForgeRecord));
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

/** Above this size, an embedded image (data URL) is shrunk before entering the tracker. */
export const EMBEDDED_IMAGE_LIMIT = 60 * 1024;
const PORTRAIT_SIDE = 384;
const ICON_SIDE = 160;

async function shrinkDataUrl(url: string, side: number): Promise<string> {
  if (typeof url !== "string" || !url.startsWith("data:image/") || url.length <= EMBEDDED_IMAGE_LIMIT) return url;
  if (url.startsWith("data:image/svg") || typeof createImageBitmap !== "function" || typeof document === "undefined") return url;
  try {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return url;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const webp = canvas.toDataURL("image/webp", 0.9);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.9);
  } catch {
    return url;
  }
}

/**
 * The tracker keeps encounters and characters in localStorage (about 5 MB in all): Forge sheets keep their
 * images in full definition, so large embedded images are shrunk for the tracker only (portrait 384 px,
 * totem and abilities 160 px). The Forge record itself is not modified.
 */
export async function lightenForTracker(record: ForgeRecord): Promise<ForgeRecord> {
  const sheet = record?.sheet;
  if (!sheet || typeof sheet !== "object") return record;
  const copy: Record<string, any> = { ...sheet };
  copy.portrait = await shrinkDataUrl(sheet.portrait, PORTRAIT_SIDE);
  if (sheet.image) copy.image = await shrinkDataUrl(sheet.image, PORTRAIT_SIDE);
  if (sheet.totem && typeof sheet.totem === "object")
    copy.totem = { ...sheet.totem, image: await shrinkDataUrl(sheet.totem.image, ICON_SIDE) };
  if (Array.isArray(sheet.capacities))
    copy.capacities = await Promise.all(
      sheet.capacities.map(async (item: any) =>
        item && typeof item === "object" ? { ...item, image: await shrinkDataUrl(item.image, ICON_SIDE) } : item
      )
    );
  return { ...record, sheet: copy };
}
