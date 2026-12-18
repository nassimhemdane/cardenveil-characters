import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { DiceDisplayContext } from "./DiceDisplay";
import { CardenveilStatBlock } from "./CardenveilStatBlock";

test("une fiche partielle contenant des valeurs incohérentes ne vide pas la page", () => {
  const block = NpcToStatBlock({
    identity: { tier: 3 },
    weapons: [null],
    phases: [null],
    capacities: [null, { name: { original: "préservé" }, description: "3d6" }],
    passives: { traits: [{ nom: { original: "trait" } }] }
  });
  const view = render(<CardenveilStatBlock creature={block.Cardenveil} />);
  expect(view.queryByText("Résistances mineures")).toBeNull();
  expect(view.getAllByText(/préservé/).length).toBeGreaterThan(0);
  expect(view.container.querySelector(".c-native-npc")).toBeTruthy();
  expect(view.container.querySelector("pre")).toBeNull();
});

test("une capacité native FIXED se teste sans main ni ressources inventées", async () => {
  const block = NpcToStatBlock({
    capacities: [
      { name: "Dégâts fixes", damage: [{ mode: "FIXED", value: 15 }] }
    ]
  });
  const show=jest.fn();
  const view = render(<DiceDisplayContext.Provider value={{show,results:[]}}><CardenveilStatBlock creature={block.Cardenveil} /></DiceDisplayContext.Provider>);
  fireEvent.click(view.getByRole("button", { name: "Utiliser Dégâts fixes" }));
  await waitFor(()=>expect(show).toHaveBeenCalledWith(expect.objectContaining({total:15})));
});
