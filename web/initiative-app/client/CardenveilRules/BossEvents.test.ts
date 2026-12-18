import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { evaluateBossEvents } from "./BossEvents";

const creatureWithTriggers = () => {
  const creature = DefaultCardenveilCreature();
  creature.events = [
    { id: "hp", name: "Rage", description: "", trigger: "50 % des PV", ready: false, confirmed: false },
    { id: "round", name: "Renfort", description: "", trigger: "round 3", ready: false, confirmed: false },
    { id: "ally", name: "Vengeance", description: "", trigger: "mort d'un allié", ready: false, confirmed: false },
    { id: "condition", name: "Briser", description: "", trigger: "condition Gelé", ready: false, confirmed: false }
  ];
  return creature;
};

test("marque les événements automatiques comme prêts sans les confirmer", () => {
  const events = evaluateBossEvents(creatureWithTriggers(), {
    round: 3, hpCurrent: 40, hpMaximum: 100, allyDefeated: true, conditions: ["Gelé"]
  });
  expect(events.every(event => event.ready)).toBe(true);
  expect(events.every(event => !event.confirmed)).toBe(true);
});

test("ne déclenche pas un événement avant son seuil", () => {
  const events = evaluateBossEvents(creatureWithTriggers(), {
    round: 1, hpCurrent: 80, hpMaximum: 100, allyDefeated: false, conditions: []
  });
  expect(events.every(event => !event.ready)).toBe(true);
});
