import { forgeListings, isOwnForgeRecord, lightenForTracker } from "./ForgeRecords";
import { importBestiaryRequests, parseBestiaryQuery } from "./BestiaryQueryImport";
import { CardenveilCharacterToStatBlock } from "./CardenveilCharacterImporter";

describe("Forge records", () => {
  const sheet = { identity: { nom: "Loup de test", tier: 2, niveau: 3, typeCreature: "Bête" } };

  test("published copies stay out unless modified in the Forge", () => {
    expect(isOwnForgeRecord({ id: "r-a", sheet })).toBe(true);
    expect(isOwnForgeRecord({ id: "r-b", sheet, origin: { type: "site" }, createdAt: "2026-12-21T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z" })).toBe(false);
    expect(isOwnForgeRecord({ id: "r-c", sheet, origin: { type: "site" }, createdAt: "2026-12-21T10:00:00Z", updatedAt: "2026-12-21T11:00:00Z" })).toBe(true);
  });

  test("record identifiers survive the ?forge= query", () => {
    expect(parseBestiaryQuery("r-mxx8qic4-7fs3ko:2")).toEqual([{ id: "r-mxx8qic4-7fs3ko", count: 2 }]);
  });

  test("a Forge creature is added through the character converter", async () => {
    const added: any[] = [];
    const npc = { templateId: "cardenveil-npc", schemaVersion: 1, id: "loup", ...sheet, stats: { force: 12, agilite: 14, esprit: 8, social: 6 }, derived: { pvMax: 60 } };
    const result = await importBestiaryRequests([{ id: "r-a", count: 2 }], block => added.push(block), async () => npc, CardenveilCharacterToStatBlock);
    expect(result.added).toEqual(["Loup de test ×2"]);
    expect(added).toHaveLength(2);
  });

  test("listings carry name, level and the Forge source", () => {
    (URL as any).createObjectURL = () => "blob:test";
    const [listing] = forgeListings([{ id: "r-a", kind: "creature", sheet }]);
    expect(listing).toMatchObject({ Id: "forge-r-a", Name: "Loup de test", Path: "Forge", Link: "blob:test", FilterDimensions: { Level: "3", Source: "Forge", Type: "Bête" } });
  });

  test("site copies count as Forge records once asked for by id", () => {
    const site = { id: "r-b", sheet, origin: { type: "site" }, createdAt: "2026-12-21T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z" };
    expect(isOwnForgeRecord(site)).toBe(false);
  });

  test("small images and site paths go to the tracker untouched", async () => {
    const record = { id: "r-a", sheet: { ...sheet, portrait: "/assets/a/portrait.webp", totem: { nom: "T", image: "data:image/png;base64,AAAA" } } };
    const light = await lightenForTracker(record);
    expect(light.sheet.portrait).toBe("/assets/a/portrait.webp");
    expect(light.sheet.totem.image).toBe("data:image/png;base64,AAAA");
    expect(record.sheet.portrait).toBe("/assets/a/portrait.webp");
  });
});
