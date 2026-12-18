import * as React from "react";
import { fireEvent, render } from "@testing-library/react";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { NativeNpcStatBlock } from "./NativeNpcStatBlock";
import { DiceDisplayContext } from "./DiceDisplay";
import { advanceBanners } from "./CombatantBanners";
import { HumanFields } from "./HumanFields";
test("le MJ peut utiliser une capacité sans carte ni ressource disponible", () => {
  const creature = NpcToStatBlock({
    identity: { nom: "MJ libre", tier: 3 },
    resources: { actions: 0, bonusActions: 0, reactions: 0 },
    capacities: [
      {
        name: "Frappe",
        usage: "Action",
        cost: { total: 99, color: "red" },
        damage: [{ mode: "FIXED", value: 15 }]
      }
    ]
  }).Cardenveil;
  const show = jest.fn(),
    onChange = jest.fn();
  const view = render(
    <DiceDisplayContext.Provider value={{ show, results: [] }}>
      <NativeNpcStatBlock creature={creature} onChange={onChange} />
    </DiceDisplayContext.Provider>
  );
  fireEvent.click(view.getByRole("button", { name: "Utiliser Frappe" }));
  expect(show).toHaveBeenCalledWith(expect.objectContaining({ total: 15 }));
  expect(onChange).not.toHaveBeenCalled();
  expect(view.queryByText(/Cartes du MJ/)).toBeNull();
});
test("le texte complet apparaît une seule fois et FIXED ne propose pas de curseur", () => {
  const creature = NpcToStatBlock({
    capacities: [
      {
        name: "Fixe",
        description: "Une description unique.",
        damage: [{ mode: "FIXED", value: 7 }]
      }
    ]
  }).Cardenveil;
  const view = render(<NativeNpcStatBlock creature={creature} />);
  expect(view.getAllByText("Une description unique.")).toHaveLength(1);
  expect(view.queryByRole("slider")).toBeNull();
});
test("un repère reste jusqu’à la fin du round et la fin du prochain tour", () => {
  const mark = { id: "a", color: "#ffffff", placedRound: 1, anchorRound: null };
  const sameRound=advanceBanners(advanceBanners([mark],1,true),1,false);
  expect(sameRound).toHaveLength(1);
  expect(advanceBanners(sameRound,2,false)).toEqual([]);
  const placedDuring=advanceBanners([{...mark,skipCurrent:true}],1,false);
  const next=advanceBanners(placedDuring,2,true);
  expect(next).toHaveLength(1);
  expect(advanceBanners(next,2,false)).toEqual([]);
});
test("les données de lecture masquent identifiants, valeurs absentes et index techniques", () => {
  const view = render(
    <HumanFields
      value={{
        id: "SECRET-ID",
        schemaVersion: 1,
        description: "Profil utile",
        notes: null
      }}
    />
  );
  expect(view.getByText("Profil utile")).toBeTruthy();
  expect(view.queryByText("SECRET-ID")).toBeNull();
  expect(view.queryByText("null")).toBeNull();
});

test("les composantes mixtes restent distinctes dans le résultat central", () => {
  const creature = NpcToStatBlock({
    capacities: [
      {
        name: "Mixte",
        damage: [
          { mode: "FIXED", value: 3, damageType: "feu" },
          { mode: "FIXED", value: 4, damageType: "froid" }
        ]
      }
    ]
  }).Cardenveil;
  const show = jest.fn();
  const view = render(
    <DiceDisplayContext.Provider value={{ show, results: [] }}>
      <NativeNpcStatBlock creature={creature} />
    </DiceDisplayContext.Provider>
  );
  fireEvent.click(view.getByRole("button", { name: "Utiliser Mixte" }));
  expect(show).toHaveBeenCalledWith(
    expect.objectContaining({
      total: 7,
      components: [
        { label: "3 · feu", total: 3 },
        { label: "4 · froid", total: 4 }
      ]
    })
  );
});

test("la moyenne des Minions est exacte et conserve les états individuels", () => {
  const { groupCombatants } = require("../InitiativeList/InitiativeList");
  const block = NpcToStatBlock({
    id: "minion-test",
    identity: { nom: "Minion", tier: 1 },
    derived: { pvMax: 10 }
  });
  const members = [9, 10, 11].map((Initiative, index) => ({
    Id: String(index),
    Initiative,
    StatBlock: block,
    CurrentHP: 10 - index
  }));
  const grouped = groupCombatants(members, true);
  expect(grouped).toHaveLength(1);
  expect(grouped[0].initiative).toBe(10);
  expect(grouped[0].members).toEqual(members);
  expect(groupCombatants(members, false)).toHaveLength(3);
  expect(groupCombatants(members.slice(0, 2), true)[0].initiative).toBe(9.5);
  expect(members.map(item => item.CurrentHP)).toEqual([10, 9, 8]);
});
