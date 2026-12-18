import { ImportCardenveilCharacter } from "../../common/CardenveilCreature";
import { StatBlock } from "../../common/StatBlock";
import { AccountClient } from "../Account/AccountClient";
import { Store } from "../Utility/Store";
import * as JSZip from "jszip";
import { isNpcSource } from "../../common/CardenveilNpc";
import { NpcToStatBlock } from "./CardenveilNpcImporter";

export function CardenveilCharacterToStatBlock(
  source: Record<string, any>
): StatBlock {
  if (isNpcSource(source)) return NpcToStatBlock(source);
  const creature = ImportCardenveilCharacter(source);
  const statBlock = StatBlock.Default();
  statBlock.Id = source.id || AccountClient.MakeId(creature.identity.name);
  statBlock.Name = creature.identity.name;
  statBlock.Source = "Cardenveil";
  statBlock.Type = creature.identity.type || "Personnage";
  statBlock.ImageURL = creature.identity.portrait || "";
  statBlock.Player = creature.playerCharacter ? "player" : "";
  statBlock.HP = { Value: creature.combat.hp.maximum, Notes: "" };
  statBlock.AC = {
    Value: creature.combat.ac || 0,
    Notes: "Compatibilité uniquement"
  };
  statBlock.Speed = creature.combat.speed ? [`${creature.combat.speed} m`] : [];
  statBlock.InitiativeModifier = creature.combat.initiative;
  statBlock.DamageResistances = [...creature.combat.resistances];
  statBlock.DamageImmunities = [...creature.combat.immunities];
  statBlock.DamageVulnerabilities = [...creature.combat.vulnerabilities];
  statBlock.Description = creature.identity.description || "";
  statBlock.Cardenveil = creature;
  return statBlock;
}

export async function ImportCardenveilCharactersFile(
  file: File,
  mode: "auto" | "npc" = "auto"
): Promise<number> {
  const parsed = file.name.toLocaleLowerCase().endsWith(".zip")
    ? await readCharacterArchive(file)
    : JSON.parse(await file.text());
  return ImportCardenveilCharacterData(parsed, mode);
}

export async function ImportCardenveilCharacterData(
  parsed: any,
  mode: "auto" | "npc" = "auto"
): Promise<number> {
  const characters = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.characters)
    ? parsed.characters
    : [parsed];
  const valid = characters.filter(
    character =>
      character &&
      typeof character === "object" &&
      !Array.isArray(character) &&
      (mode === "npc" ||
        character.identity ||
        character.stats ||
        isNpcSource(character))
  );
  await Promise.all(
    valid.map(async source => {
      const statBlock =
        mode === "npc"
          ? NpcToStatBlock(source)
          : CardenveilCharacterToStatBlock(source);
      if (statBlock.Cardenveil?.npcDefinition) {
        await Store.Save(Store.StatBlocks, statBlock.Id, statBlock);
        return;
      }
      await Store.Save(Store.PersistentCharacters, statBlock.Id, {
        Id: statBlock.Id,
        Version: statBlock.Version,
        Name: statBlock.Name,
        Path: "Cardenveil",
        LastUpdateMs: Date.now(),
        CurrentHP:
          statBlock.Cardenveil?.combat.hp.current ?? statBlock.HP.Value,
        StatBlock: statBlock,
        Notes: ""
      });
    })
  );
  return valid.length;
}

async function readCharacterArchive(file: File): Promise<any> {
  const zip = await JSZip.loadAsync(file);
  const candidates = Object.values(zip.files).filter(
    entry => !entry.dir && entry.name.toLocaleLowerCase().endsWith(".json")
  );
  if (!candidates.length)
    throw new Error("L'archive ne contient aucun fichier JSON.");
  const preferred =
    candidates.find(entry =>
      /(^|\/)(character|characters|sheet|data)\.json$/i.test(entry.name)
    ) || candidates[0];
  const parsed = JSON.parse(await preferred.async("string"));
  const characters = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.characters)
    ? parsed.characters
    : [parsed];
  for (const character of characters)
    await embedArchiveImages(character, zip, preferred.name);
  return Array.isArray(parsed)
    ? characters
    : Array.isArray(parsed.characters)
    ? { ...parsed, characters }
    : characters[0];
}

async function embedArchiveImages(
  character: any,
  zip: JSZip,
  jsonPath: string
) {
  const imageHolders = [
    character,
    character.totem,
    ...(character.capacities || [])
  ].filter(Boolean);
  for (const holder of imageHolders) {
    for (const key of ["portrait", "image"]) {
      const reference = holder[key];
      if (!reference || /^data:|^https?:|^\//i.test(reference)) continue;
      const normalized = resolveZipPath(jsonPath, reference);
      const entry =
        zip.file(normalized) || zip.file(reference.replace(/^\.\//, ""));
      if (!entry) continue;
      const base64 = await entry.async("base64");
      holder[key] = `data:${mimeType(entry.name)};base64,${base64}`;
    }
  }
}

function resolveZipPath(jsonPath: string, reference: string): string {
  const parts = [
    ...jsonPath.split("/").slice(0, -1),
    ...reference.replace(/\\/g, "/").split("/")
  ];
  const resolved: string[] = [];
  parts.forEach(part =>
    part === ".." ? resolved.pop() : part !== "." && resolved.push(part)
  );
  return resolved.join("/");
}

function mimeType(name: string): string {
  const extension = name.split(".").pop()?.toLocaleLowerCase();
  return extension === "svg"
    ? "image/svg+xml"
    : extension === "jpg" || extension === "jpeg"
    ? "image/jpeg"
    : extension === "webp"
    ? "image/webp"
    : "image/png";
}
