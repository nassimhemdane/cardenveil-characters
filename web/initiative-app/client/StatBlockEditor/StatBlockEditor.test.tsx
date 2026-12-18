import * as Enzyme from "enzyme";
import * as React from "react";
import { act } from "react-dom/test-utils";

import { StatBlockEditor } from "./StatBlockEditor";

import { StatBlock } from "../../common/StatBlock";
import { Listing } from "../Library/Listing";
import { Listable } from "../../common/Listable";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";

const CURRENT_APP_VERSION = require("../../package.json").version;
process.env.VERSION = CURRENT_APP_VERSION;

describe("StatBlockEditor", () => {
  let editor: Enzyme.ReactWrapper<any, any>;
  let saveCallback: jest.Mock<void>;
  let saveAsCallback: jest.Mock<void>;
  let saveAsCharacterCallback: jest.Mock<void>;
  let statBlock: StatBlock;

  beforeEach(() => {
    statBlock = { ...StatBlock.Default(), Name: "Creature" };
    const listing = new Listing<Listable>(
      {
        ...statBlock,
        SearchHint: StatBlock.GetSearchHint(statBlock),
        FilterDimensions: StatBlock.FilterDimensions(statBlock),
        Link: "/",
        LastUpdateMs: 0
      },
      "localAsync",
      statBlock
    );
    saveCallback = jest.fn();
    saveAsCallback = jest.fn();
    saveAsCharacterCallback = jest.fn();
    editor = Enzyme.mount(
      <StatBlockEditor
        statBlock={statBlock}
        editorTarget="library"
        onClose={jest.fn()}
        onSave={saveCallback}
        onSaveAsCopy={saveAsCallback}
        onSaveAsCharacter={saveAsCharacterCallback}
        currentListings={[listing]}
      />
    );
  });

  afterEach(() => {
    editor.unmount();
  });

  function simulate(
    selector: string,
    event: string,
    data?: Record<string, unknown>
  ) {
    act(() => {
      editor.find(selector).simulate(event, data);
    });
    editor.update();
  }

  async function submitEditor() {
    await act(async () => {
      editor.find("form.c-statblock-editor").simulate("submit");
      await Promise.resolve();
    });
    editor.update();
  }

  const nativeNpc = {
    schemaVersion: 1,
    templateId: "cardenveil-npc",
    id: "choufleur",
    identity: { nom: "Choufleur", tier: 5 },
    derived: { pvMax: 370 },
    resources: { actions: 2, bonusActions: 2, reactions: 2 },
    capacities: [
      {
        name: "Coup de hache",
        usage: "Action",
        code: "AT",
        damage: [{ mode: "DB", value: 2.5, weaponId: "hache" }]
      }
    ],
    extension: { preserve: false }
  };

  function mountStatBlock(source: StatBlock) {
    editor.unmount();
    statBlock = source;
    editor = Enzyme.mount(
      <StatBlockEditor
        statBlock={source}
        editorTarget="library"
        onClose={jest.fn()}
        onSave={saveCallback}
        onSaveAsCopy={saveAsCallback}
        currentListings={[]}
      />
    );
  }

  function pasteDefinition(source: any) {
    const node = editor.find(".c-definition-editor").getDOMNode();
    simulate(".c-definition-editor", "paste", {
      target: node,
      currentTarget: node,
      clipboardData: { getData: () => JSON.stringify(source) },
      preventDefault: jest.fn()
    });
  }
  function pasteJson(source: any) {
    simulate(".c-statblock-editor__json-button", "click");
    pasteDefinition(source);
  }

  test("crée Choufleur depuis le JSON natif sans nom saisi hors du JSON", async () => {
    mountStatBlock({ ...StatBlock.Default(), Name: "" });
    pasteJson(nativeNpc);
    await submitEditor();
    expect(saveCallback).toHaveBeenCalledTimes(1);
    const saved = saveCallback.mock.calls[0][0] as StatBlock;
    expect(saved).toMatchObject({
      Id: statBlock.Id,
      Name: "Choufleur",
      HP: { Value: 370 }
    });
    expect(saved.Cardenveil.npcDefinition.capacities[0].damage[0].value).toBe(
      2.5
    );
    expect(saved.Cardenveil.npcDefinition.extension).toEqual({
      preserve: false
    });
    expect(saved).not.toHaveProperty("StatBlockJSON");
  });

  test("remplace une ancienne fiche par le PNJ natif en conservant son identifiant de bibliothèque", async () => {
    pasteJson(nativeNpc);
    await submitEditor();
    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        Id: statBlock.Id,
        Name: "Choufleur",
        HP: { Value: 370, Notes: "" }
      })
    );
  });

  test("le passage JSON vers Standard conserve le PNJ et les changements suivants", async () => {
    pasteJson(nativeNpc);
    act(() => {
      editor
        .find(".c-statblock-editor__mode-toggle button")
        .at(0)
        .simulate("click");
    });
    await act(async () => {
      await Promise.resolve();
    });
    editor.update();
    expect(editor.find('textarea[name="StatBlockJSON"]')).toHaveLength(0);
    act(() => {
      editor
        .find('input[aria-label="Nom"]')
        .first()
        .simulate("change", { target: { value: "Choufleur modifié" } });
    });
    editor.update();
    simulate(".c-statblock-editor__json-button", "click");
    expect(editor.find('input[aria-label="Nom"]').first().prop("value")).toBe(
      "Choufleur modifié"
    );
    await submitEditor();
    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({ Name: "Choufleur modifié" })
    );
  });

  test("ouvre directement le JSON natif quand on édite un PNJ natif", async () => {
    mountStatBlock(NpcToStatBlock(nativeNpc));
    pasteJson({ ...nativeNpc, derived: { pvMax: 410 } });
    await submitEditor();
    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        Name: "Choufleur",
        HP: { Value: 410, Notes: "" }
      })
    );
  });

  test("accepte une définition PNJ partielle dans la création de créature", async () => {
    pasteJson({ identity: { nom: "PNJ partiel" } });
    await submitEditor();
    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        Name: "PNJ partiel",
        HP: { Value: null, Notes: "PV non renseignés" }
      })
    );
  });

  test.each([null, [], 42])(
    "refuse une valeur JSON sans fiche : %p",
    async source => {
      pasteJson(source);
      await submitEditor();
      expect(saveCallback).not.toHaveBeenCalled();
      expect(editor.text()).toContain("Une fiche doit être un objet JSON");
    }
  );

  test("Calls saveCallback with the provided statblock", async () => {
    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith({
      ...statBlock,
      CustomFields: []
    });
  });

  test("Saves name changes", async () => {
    simulate(`input[name="Name"]`, "change", {
      target: { name: "Name", value: "Snarf" }
    });

    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({ Name: "Snarf" })
    );
  });

  test("Saves path changes", async () => {
    simulate(`.autohide-field__open-button`, "click");
    simulate(`input[name="Path"]`, "change", {
      target: { name: "Path", value: "SomeFolder" }
    });

    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({ Path: "SomeFolder" })
    );
  });

  test("Saves current version", async () => {
    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({ Version: CURRENT_APP_VERSION })
    );
  });

  test("Parses numeric fields", async () => {
    simulate(`input[name="HP.Value"]`, "change", {
      target: { name: "HP.Value", value: "10" }
    });

    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        HP: expect.objectContaining({ Value: 10 })
      })
    );
  });

  test("calls saveAs when Save as a copy is checked", async () => {
    simulate(`input[name="Name"]`, "change", {
      target: { name: "Name", value: "Snarf" }
    });
    simulate(`input[name="Name"]`, "blur", { target: { name: "Name" } });
    act(() => {
      editor.instance().forceUpdate();
    });
    simulate(`.c-toggle#toggle_SaveAs`, "click");

    await submitEditor();

    const editedStatBlock = saveAsCallback.mock.calls[0][0];
    expect(editedStatBlock.Id).not.toEqual(statBlock.Id);
    expect(editedStatBlock.Name).toEqual("Snarf");
    expect(editedStatBlock).not.toHaveProperty("SaveAs");
  });

  test("calls saveAsCharacter when Save as a character is checked", async () => {
    simulate(`input[name="Name"]`, "change", {
      target: { name: "Name", value: "Snarf" }
    });
    simulate(`input[name="Name"]`, "blur", { target: { name: "Name" } });
    act(() => {
      editor.instance().forceUpdate();
    });
    simulate(`.c-toggle#toggle_SaveAsCharacter`, "click");

    await submitEditor();

    const editedStatBlock = saveAsCharacterCallback.mock.calls[0][0];
    expect(editedStatBlock.Id).not.toEqual(statBlock.Id);
    expect(editedStatBlock.Name).toEqual("Snarf");
    expect(editedStatBlock).not.toHaveProperty("SaveAs");
  });

  test("parses JSON if JSON editor is used", async () => {
    pasteJson({ Type: "Edited in JSON" });
    await submitEditor();

    expect(saveCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        Name: "Creature",
        Type: "Edited in JSON"
      })
    );
  });

  test("versionne une fiche Cardenveil et conserve la révision précédente", async () => {
    editor.unmount();
    const creature = DefaultCardenveilCreature();
    creature.identity.name = "Gardien";
    creature.library = {
      version: 2,
      isTemplate: false,
      lineageId: "lineage-1",
      updatedAt: "2026-01-01T00:00:00.000Z",
      revisions: []
    };
    statBlock = {
      ...StatBlock.Default(),
      Id: "gardien",
      Name: "Gardien",
      Cardenveil: creature
    };
    editor = Enzyme.mount(
      <StatBlockEditor
        statBlock={statBlock}
        editorTarget="library"
        onClose={jest.fn()}
        onSave={saveCallback}
        onSaveAsCopy={saveAsCallback}
        onSaveAsCharacter={saveAsCharacterCallback}
        currentListings={[]}
      />
    );

    simulate(`input[name="Cardenveil.library.isTemplate"]`, "change", {
      target: {
        name: "Cardenveil.library.isTemplate",
        checked: true,
        type: "checkbox"
      }
    });
    await submitEditor();

    const saved = saveCallback.mock.calls[0][0] as StatBlock;
    expect(saved.Cardenveil?.library?.version).toBe(3);
    expect(saved.Cardenveil?.library?.isTemplate).toBe(true);
    expect(saved.Cardenveil?.library?.lineageId).toBe("lineage-1");
    expect(saved.Cardenveil?.library?.revisions).toHaveLength(1);
    expect(saved.Cardenveil?.library?.revisions[0].version).toBe(2);
  });
});
