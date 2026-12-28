import * as React from "react";

import axios from "axios";
import * as _ from "lodash";

import { Spell } from "../../common/Spell";
import { StatBlock } from "../../common/StatBlock";
import { Account } from "../Account/Account";
import { AccountClient } from "../Account/AccountClient";
import { Store } from "../Utility/Store";
import { SavedEncounter } from "../../common/SavedEncounter";
import { PersistentCharacter } from "../../common/PersistentCharacter";
import { Library, useLibrary } from "./useLibrary";
import { Listable, ListingMeta } from "../../common/Listable";
import {
  ImportOpen5eSpell,
  ImportOpen5eV2StatBlock
} from "../Importers/Open5eImporter";
import { Settings } from "../../common/Settings";
import { env } from "../Environment";
import { CardenveilCharacterToStatBlock } from "../Importers/CardenveilCharacterImporter";
import { forgeListings, lightenForTracker, listForgeRecords } from "../Importers/ForgeRecords";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";

export type UpdatePersistentCharacter = (
  persistentCharacterId: string,
  updates: Partial<PersistentCharacter>
) => void;

export const LibraryFriendlyNames = {
  StatBlocks: "Créatures",
  PersistentCharacters: "Personnages",
  Encounters: "Rencontres",
  Spells: "Sorts"
};

export const LibraryStoreNames: Record<LibraryType, string> = {
  StatBlocks: Store.StatBlocks,
  PersistentCharacters: Store.PersistentCharacters,
  Encounters: Store.SavedEncounters,
  Spells: Store.Spells
};

export type LibraryType = keyof typeof LibraryFriendlyNames;

export function GetDefaultForLibrary(libraryType: LibraryType): Listable {
  if (libraryType === "StatBlocks") {
    return StatBlock.Default();
  }
  if (libraryType === "PersistentCharacters") {
    return PersistentCharacter.Default();
  }
  if (libraryType === "Encounters") {
    return SavedEncounter.Default();
  }
  if (libraryType === "Spells") {
    return Spell.Default();
  }

  return null;
}

export interface Libraries {
  PersistentCharacters: Library<PersistentCharacter>;
  StatBlocks: Library<StatBlock>;
  Encounters: Library<SavedEncounter>;
  Spells: Library<Spell>;
  /** Reloads everything the site and the Forge publish; resolves with the collections that failed. */
  RefreshPublished: () => Promise<string[]>;
}

function dummyLibrary<T extends Listable>(): Library<T> {
  return {
    AddListings: () => {},
    ReplaceCollection: () => {},
    DeleteListing: () => Promise.resolve(),
    GetAllListings: () => [],
    GetOrCreateListingById: () => Promise.resolve(null),
    SaveEditedListing: () => Promise.resolve(null),
    SaveNewListing: () => Promise.resolve(null),
    UpdateListings: () => Promise.resolve()
  };
}

export const LibrariesContext = React.createContext<Libraries>({
  StatBlocks: dummyLibrary(),
  Encounters: dummyLibrary(),
  PersistentCharacters: dummyLibrary(),
  Spells: dummyLibrary(),
  RefreshPublished: () => Promise.resolve([])
});

export function useLibraries(
  settings: Settings,
  accountClient: AccountClient,
  allPersistentCharactersLoaded: () => void
): Libraries {
  const isLoadingComplete = React.useRef({
    localAsync: false,
    account: false
  });

  const signalLoadComplete = (loadSource: "localAsync" | "account") => {
    isLoadingComplete.current[loadSource] = true;
    if (
      isLoadingComplete.current.localAsync &&
      isLoadingComplete.current.account
    ) {
      allPersistentCharactersLoaded();
    }
  };

  const PersistentCharacters = useLibrary(
    Store.PersistentCharacters,
    "persistentcharacters",
    {
      createEmptyListing: PersistentCharacter.Default,
      accountSave: accountClient.SavePersistentCharacter,
      accountDelete: accountClient.DeletePersistentCharacter,
      getFilterDimensions: PersistentCharacter.GetFilterDimensions,
      getSearchHint: PersistentCharacter.GetSearchHint,
      signalLoadComplete
    }
  );
  const StatBlocks = useLibrary(Store.StatBlocks, "statblocks", {
    createEmptyListing: StatBlock.Default,
    accountSave: accountClient.SaveStatBlock,
    accountDelete: accountClient.DeleteStatBlock,
    getFilterDimensions: StatBlock.FilterDimensions,
    getSearchHint: StatBlock.GetSearchHint
  });
  const Encounters = useLibrary(Store.SavedEncounters, "encounters", {
    createEmptyListing: SavedEncounter.Default,
    accountSave: accountClient.SaveEncounter,
    accountDelete: accountClient.DeleteEncounter,
    getFilterDimensions: () => ({}),
    getSearchHint: SavedEncounter.GetSearchHint
  });

  const Spells = useLibrary(Store.Spells, "spells", {
    createEmptyListing: Spell.Default,
    accountSave: accountClient.SaveSpell,
    accountDelete: accountClient.DeleteSpell,
    getFilterDimensions: Spell.GetFilterDimensions,
    getSearchHint: Spell.GetSearchHint
  });

  const libraries: Libraries = {
    StatBlocks,
    PersistentCharacters,
    Encounters,
    Spells,
    RefreshPublished: () => refreshPublished(StatBlocks, PersistentCharacters)
  };

  React.useEffect(() => {
    preloadSpells(Spells, settings);
    preloadStatBlocks(StatBlocks, settings);
    preloadCardenveilTemplates(StatBlocks);
    libraries.RefreshPublished();

    getAccountOrSampleCharacters(
      accountClient,
      PersistentCharacters,
      libraries,
      signalLoadComplete
    );
  }, []);

  return libraries;
}

async function refreshPublished(
  statBlocks: Library<StatBlock>,
  persistentCharacters: Library<PersistentCharacter>
): Promise<string[]> {
  const loaded = await Promise.all([
    preloadCardenveilCharacters(persistentCharacters),
    preloadCardenveilBestiary(statBlocks),
    preloadForge(statBlocks, persistentCharacters)
  ]);
  return ["personnages", "bestiaire", "Forge"].filter((_name, i) => !loaded[i]);
}

async function preloadCardenveilCharacters(
  persistentCharacters: Library<PersistentCharacter>
) {
  try {
    const response = await axios.get<ListingMeta[]>(`${env.BaseUrl}/data/cardenveil-characters/index.json`);
    persistentCharacters.ReplaceCollection("site", response.data, source =>
      PersistentCharacter.Initialize(CardenveilCharacterToStatBlock(source))
    );
    return true;
  } catch (error) {
    console.warn(`Problem loading Cardenveil characters: ${error}`);
    return false;
  }
}

async function preloadCardenveilTemplates(statBlocks: Library<StatBlock>) {
  try {
    const response = await axios.get<ListingMeta[]>(`${env.BaseUrl}/data/enemy-templates/index.json`);
    statBlocks.AddListings(response.data, "server");
  } catch (error) {
    console.warn(`Problem loading Cardenveil enemy templates: ${error}`);
  }
}

/** Every creature of the Bestiaire page, published by the site build as native `cardenveil-npc` JSON. */
async function preloadCardenveilBestiary(statBlocks: Library<StatBlock>) {
  try {
    const response = await axios.get<ListingMeta[]>(`${env.BaseUrl}/data/bestiaire/index.json`);
    statBlocks.ReplaceCollection("bestiaire", response.data, source => NpcToStatBlock(source));
    return true;
  } catch (error) {
    console.warn(`Problem loading Cardenveil bestiary: ${error}`);
    return false;
  }
}

/** Sheets created in the site's Forge (or received from ChatGPT), from this browser's IndexedDB. */
async function preloadForge(
  statBlocks: Library<StatBlock>,
  persistentCharacters: Library<PersistentCharacter>
) {
  try {
    const records = await Promise.all((await listForgeRecords()).map(lightenForTracker));
    const creatures = records.filter(record => record.kind === "creature");
    const characters = records.filter(record => record.kind !== "creature");
    statBlocks.ReplaceCollection("forge", forgeListings(creatures), source =>
      NpcToStatBlock(source)
    );
    persistentCharacters.ReplaceCollection(
      "forge",
      forgeListings(characters),
      source =>
        PersistentCharacter.Initialize(CardenveilCharacterToStatBlock(source))
    );
    return true;
  } catch (error) {
    console.warn(`Problem loading Forge sheets: ${error}`);
    return false;
  }
}

async function preloadStatBlocks(
  StatBlocks: Library<StatBlock>,
  settings: Settings
) {
  if (!env.HasStorage) return;
  const enabledSources = _.pickBy(
    settings.PreloadedStatBlockSources,
    isEnabled => isEnabled
  );
  for (const sourceSlug in enabledSources) {
    try {
      const response = await axios.get(`/open5e/${sourceSlug}/`);
      const open5eListings: ListingMeta[] = response.data;
      StatBlocks.AddListings(
        open5eListings,
        ["wotc-srd", "srd-2014", "srd-2024"].includes(sourceSlug)
          ? "open5e"
          : "open5e-additional",
        ImportOpen5eV2StatBlock
      );
    } catch (error) {
      console.warn(`Problem loading StatBlocks from ${sourceSlug}: ${error}`);
    }
  }
}

async function preloadSpells(Spells: Library<Spell>, settings: Settings) {
  if (!env.HasStorage) return;
  const enabledSources = _.pickBy(
    settings.PreloadedSpellSources,
    isEnabled => isEnabled
  );
  for (const sourceSlug in enabledSources) {
    try {
      const response = await axios.get(`/open5e-spells/${sourceSlug}/`);
      const open5eListings: ListingMeta[] = response.data;
      Spells.AddListings(
        open5eListings,
        sourceSlug === "wotc-srd" ? "open5e" : "open5e-additional",
        ImportOpen5eSpell
      );
    } catch (error) {
      console.warn(`Problem loading Spells from ${sourceSlug}: ${error}`);
    }
  }
}

function getAccountOrSampleCharacters(
  accountClient: AccountClient,
  PersistentCharacters: Library<PersistentCharacter>,
  libraries: Libraries,
  signalLoadComplete: (string: "localAsync" | "account") => void
) {
  accountClient.GetAccount(async account => {
    if (!account) {
      if (!env.HasStorage) {
        signalLoadComplete("account");
        return;
      }
      const persistentCharacterCount = await Store.Count(
        Store.PersistentCharacters
      );
      if (persistentCharacterCount == 0) {
        getAndAddSamplePersistentCharacters(PersistentCharacters);
      }
      signalLoadComplete("account");
      return;
    }
    if (account.persistentcharacters.length == 0) {
      // Normally useLibrary will only call signalLoadComplete if at least one loaded listing is from the account
      signalLoadComplete("account");
    }

    handleAccountSync(account, accountClient, libraries);
  });
}

const getAndAddSamplePersistentCharacters = (
  persistentCharacterLibrary: Library<PersistentCharacter>
) => {
  axios.get<StatBlock[]>(`${env.BaseUrl}/sample_players.json`).then(response => {
    if (!response) {
      return;
    }
    const statblocks = response.data;
    statblocks.forEach(statBlock => {
      statBlock.Path = "Sample Player Characters";
      const persistentCharacter = PersistentCharacter.Initialize({
        ...StatBlock.Default(),
        ...statBlock
      });
      persistentCharacterLibrary.SaveNewListing(persistentCharacter);
    });
  });
};

const handleAccountSync = (
  account: Account,
  accountClient: AccountClient,
  libraries: Libraries
) => {
  if (account.statblocks) {
    libraries.StatBlocks.AddListings(account.statblocks, "account");
  }

  if (account.persistentcharacters) {
    libraries.PersistentCharacters.AddListings(
      account.persistentcharacters,
      "account"
    );
  }

  if (account.spells) {
    libraries.Spells.AddListings(account.spells, "account");
  }

  if (account.encounters) {
    libraries.Encounters.AddListings(account.encounters, "account");
  }

  setTimeout(
    () => accountClient.SaveAllUnsyncedItems(libraries, () => {}),
    1000
  );
};
