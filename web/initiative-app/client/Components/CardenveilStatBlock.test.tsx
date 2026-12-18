import { DiceDisplayContext } from "./DiceDisplay";
import { fireEvent, render } from "@testing-library/react";
import * as React from "react";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { CardenveilStatBlock } from "./CardenveilStatBlock";
import { EventLogContext } from "../Widgets/EventLogContext";
import { formatCardenveilRollEvent } from "./CardenveilStatBlock";
import { CardenveilEncounterContext } from "../CardenveilRules/EncounterContext";
import {
  TextEnricher,
  TextEnricherContext
} from "../TextEnricher/TextEnricher";
import { DefaultRules } from "../Rules/Rules";

test("rend les quatre modificateurs cliquables avec le parseur Improved Initiative", () => {
  const rollDice = jest.fn();
  const enricher = new TextEnricher(
    rollDice,
    jest.fn(),
    jest.fn(),
    () => [],
    () => /$^/,
    new DefaultRules()
  );
  const creature = DefaultCardenveilCreature();
  creature.stats.force.score = 18;
  const view = render(
    <TextEnricherContext.Provider value={enricher}>
      <CardenveilStatBlock creature={creature} />
    </TextEnricherContext.Provider>
  );
  expect(view.getAllByRole("button", { name: /Lancer 1d20/ })).toHaveLength(4);
  fireEvent.click(view.getByRole("button", { name: "Lancer 1d20 +4" }));
  expect(rollDice).toHaveBeenCalledWith("+4");
});

test("ignore les anciens paliers et résout une attaque PNJ", () => {
  const creature = DefaultCardenveilCreature();
  creature.effectiveTurn = 1;
  creature.abilities = [
    {
      id: "t1",
      name: "Griffe",
      description: "Attaque.",
      actionType: "action",
      tier: 1,
      target: "unique",
      formula: "2d6+2"
    },
    {
      id: "t3",
      name: "Tempête",
      description: "Plus tard.",
      actionType: "action",
      tier: 3,
      target: "aoe",
      formula: "3d6"
    }
  ];
  jest.spyOn(Math, "random").mockReturnValue(0.5);
  const show=jest.fn();
  const view = render(<DiceDisplayContext.Provider value={{show,results:[]}}><CardenveilStatBlock creature={creature} /></DiceDisplayContext.Provider>);
  expect(view.getByText("Lancer 3d6")).toBeTruthy();
  fireEvent.click(view.getByText("Lancer 2d6+2"));
  expect(show).toHaveBeenCalledWith(expect.objectContaining({total:10}));
  jest.restoreAllMocks();
});

test("journalise les dés bruts, retenus, le modificateur et le total", () => {
  const event = formatCardenveilRollEvent("Golem", "Poing", "2d6+2", {
    dice: [6, 2],
    explosions: [],
    modifier: 2,
    total: 10,
    triggerDie: 6,
    outcome: "normal",
    resolvedDice: [6, 2]
  });
  expect(event).toContain("Golem — Poing");
  expect(event).toContain("dés [6, 2]");
  expect(event).toContain("NORMAL retenus [6, 2]");
  expect(event).toContain("modificateur +2");
  expect(event).toContain("total **10**");
});

test("envoie le résultat d'une capacité dans le journal de combat", () => {
  const creature = DefaultCardenveilCreature();
  creature.identity.name = "Golem";
  creature.abilities = [
    {
      id: "poing",
      name: "Poing",
      description: "Attaque.",
      actionType: "action",
      tier: 1,
      target: "unique",
      formula: "2d6+2"
    }
  ];
  const addEvent = jest.fn();
  jest.spyOn(Math, "random").mockReturnValue(0.5);
  const view = render(
    <EventLogContext.Provider value={addEvent}>
      <CardenveilStatBlock creature={creature} />
    </EventLogContext.Provider>
  );
  fireEvent.click(view.getByText("Lancer 2d6+2"));
  expect(addEvent).toHaveBeenCalledWith(
    expect.stringContaining("Golem — Poing")
  );
  expect(addEvent).toHaveBeenCalledWith(
    expect.stringContaining("total **10**")
  );
  jest.restoreAllMocks();
});

test("applique le désavantage PNJ et retient le pire jet complet", () => {
  const creature = DefaultCardenveilCreature();
  creature.identity.name = "Ombre";
  creature.abilities = [
    {
      id: "frappe",
      name: "Frappe",
      description: "",
      actionType: "action",
      tier: 1,
      target: "unique",
      formula: "1d6",
      roll: { disadvantage: 1 }
    }
  ];
  const addEvent = jest.fn();
  const random = jest
    .spyOn(Math, "random")
    .mockReturnValueOnce(0.9)
    .mockReturnValueOnce(0.5)
    .mockReturnValueOnce(0);
  const view = render(
    <EventLogContext.Provider value={addEvent}>
      <CardenveilStatBlock creature={creature} />
    </EventLogContext.Provider>
  );
  fireEvent.click(view.getByText("Lancer 1d6"));
  expect(addEvent).toHaveBeenCalledWith(expect.stringContaining("total **1**"));
  expect(addEvent).toHaveBeenCalledWith(
    expect.stringContaining("pire de 3 jets")
  );
  random.mockRestore();
});

test("laisse le MJ lancer même si le déclencheur indicatif n’est pas satisfait", () => {
  const creature = DefaultCardenveilCreature();
  creature.effectiveTurn = 1;
  creature.abilities = [
    {
      id: "phase",
      name: "Phase",
      description: "",
      actionType: "action",
      tier: 1,
      target: "unique",
      formula: "1d6",
      trigger: { round: 3 }
    }
  ];
  const onChange = jest.fn();
  const view = render(
    <CardenveilEncounterContext.Provider value={{ round: 2 }}>
      <CardenveilStatBlock creature={creature} onChange={onChange} />
    </CardenveilEncounterContext.Provider>
  );
  expect(view.getByText("Lancer 1d6").closest("button")?.disabled).toBe(false);
  expect(view.getByText("Déclencheur non satisfait.")).toBeTruthy();
  view.rerender(
    <CardenveilEncounterContext.Provider value={{ round: 3 }}>
      <CardenveilStatBlock creature={creature} onChange={onChange} />
    </CardenveilEncounterContext.Provider>
  );
  expect(view.getByText("Lancer 1d6").closest("button")?.disabled).toBe(false);
});
