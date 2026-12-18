import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { resolveGroupSavingThrow } from "./GroupSavingThrow";

test("résout une sauvegarde séparée pour chaque cible sélectionnée", () => {
  const first = DefaultCardenveilCreature(); first.stats.agilite.score = 14;
  const second = DefaultCardenveilCreature(); second.stats.agilite.score = 8;
  const rolls = [0.45, 0.95];
  const result = resolveGroupSavingThrow([
    { id: "a", name: "A", creature: first }, { id: "b", name: "B", creature: second }
  ], "acrobaties", 12, undefined, () => rolls.shift()!);
  expect(result).toEqual([
    { id: "a", name: "A", die: 10, bonus: 2, total: 12, success: true },
    { id: "b", name: "B", die: 20, bonus: -1, total: 19, success: true }
  ]);
});

test("accepte une surcharge manuelle explicite", () => {
  const creature = DefaultCardenveilCreature();
  const [result] = resolveGroupSavingThrow([{ id: "a", name: "A", creature }], "speciale", 15, 7, () => 0.35);
  expect(result).toMatchObject({ die: 8, bonus: 7, total: 15, success: true });
});
