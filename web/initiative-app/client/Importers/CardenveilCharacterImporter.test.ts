import { CardenveilCharacterToStatBlock, ImportCardenveilCharactersFile } from "./CardenveilCharacterImporter";
import { Store } from "../Utility/Store";
import * as JSZip from "jszip";

test("convertit une fiche Cardenveil en statblock compatible", () => {
  const block = CardenveilCharacterToStatBlock({ id: "mimyr", identity: { nom: "Mimyr", race: "Aasimar" },
    stats: { force: 10, agilite: 12, esprit: 18, social: 14 }, derived: { pvMax: 50, pvActuels: 41 }, defense: { armure: 2, parade: 1 },
    resources: { tokens: { force: 3 }, cards: { main: [{ id: "c1", nom: "Audace", enseigne: "coeur" }] } },
    totem: { nom: "Aurore", description: "Éclaire les alliés", effects: ["Lumière"] } });
  expect(block.Id).toBe("mimyr"); expect(block.Name).toBe("Mimyr");
  expect(block.Cardenveil?.schema).toBe("cardenveil-creature");
  expect(block.Player).toBe("player");
  expect(block.Cardenveil?.playerState?.tokens.force.current).toBe(3);
  expect(block.Cardenveil?.playerState?.cards.hand[0].name).toBe("Audace");
  expect(block.Cardenveil?.playerState?.totem?.name).toBe("Aurore");
});

test("importe une archive ZIP et embarque ses images", async () => {
  const zip = new JSZip();
  zip.file("fiche/character.json", JSON.stringify({ id: "zip-hero", identity: { nom: "Zip Hero" },
    stats: { force: 10, agilite: 10, esprit: 10, social: 10 }, portrait: "images/portrait.png" }));
  zip.file("fiche/images/portrait.png", Uint8Array.from([137, 80, 78, 71]));
  const bytes = await zip.generateAsync({ type: "uint8array" });
  const save = jest.spyOn(Store, "Save").mockResolvedValue();
  const count = await ImportCardenveilCharactersFile(new File([bytes], "hero.zip", { type: "application/zip" }));
  expect(count).toBe(1);
  expect(save.mock.calls[0][2].StatBlock.ImageURL).toMatch(/^data:image\/png;base64,/);
  save.mockRestore();
});
