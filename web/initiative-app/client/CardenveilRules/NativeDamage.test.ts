import { normalizeNpc } from "../../common/CardenveilNpc";
import { rollNativeCapacity, rollNativeDamage } from "./NativeDamage";

const source = (properties: string[] = []) =>
  normalizeNpc({
    stats: { force: 14 },
    weapons: [
      {
        id: "axe",
        de: "1d8",
        caracteristique: "Force",
        bonusDegats: 1,
        proprietes: properties
      }
    ]
  }).definition;
const sequence = (...values: number[]) => {
  let index = 0;
  return () => {
    if (index >= values.length) throw new Error("Jet inattendu");
    return (values[index++] - 0.5) / 8;
  };
};
const db = { mode: "DB", value: 1, weaponId: "axe" };

test("DB : miss donne zéro, critique explose récursivement", () => {
  expect(rollNativeDamage(db, source(), 0, 0, sequence(1)).total).toBe(0);
  const result = rollNativeDamage(db, source(), 0, 0, sequence(8, 8, 3));
  expect(result.total).toBe(22);
  expect(result.explosions).toEqual([8, 3]);
  expect(result.critical).toBe(true);
});

test("Finesse ajoute le modificateur à chaque critique", () => {
  expect(
    rollNativeDamage(db, source(["Finesse"]), 0, 0, sequence(8, 8, 3)).total
  ).toBe(28);
});

test("avantage DB sélectionne le naturel avant les explosions", () => {
  const result = rollNativeDamage(db, source(), 2, 1, sequence(2, 8, 4, 3));
  expect(result.dice).toEqual([2, 8, 4]);
  expect(result.retained).toEqual([8]);
  expect(result.explosions).toEqual([3]);
  expect(result.total).toBe(14);
  expect(rollNativeDamage(db, source(), 0, 1, sequence(8, 1, 4)).total).toBe(0);
});

test("VB : ajoute deux dés par avantage net et conserve le nombre initial", () => {
  const random = jest.fn(() => 0.99);
  const result = rollNativeDamage(
    { mode: "VB", value: 10 },
    source(),
    2,
    0,
    random
  );
  expect(random).toHaveBeenCalledTimes(14);
  expect(result.retained).toHaveLength(10);
  expect(result.total).toBe(60);
  expect(result.critical).toBe(false);
  expect(result.explosions).toEqual([]);
  let index = 0;
  const low = rollNativeDamage(
    { mode: "VB", value: 2 },
    source(),
    0,
    1,
    () => [0, 0.99, 0.5, 0.2][index++]
  );
  expect(low.retained).toEqual([1, 2]);
});

test("FIXED ne lance rien et deux DB indépendants diffèrent d'un multiplicateur", () => {
  expect(
    rollNativeDamage({ mode: "FIXED", value: 15 }, source(), 2, 0, sequence())
      .total
  ).toBe(15);
  const independent = rollNativeCapacity(
    { damage: [db, db] },
    source(),
    0,
    0,
    sequence(2, 6)
  );
  expect(independent.map(result => result.total)).toEqual([5, 9]);
  expect(
    rollNativeDamage({ ...db, value: 2 }, source(), 0, 0, sequence(2), false)
      .total
  ).toBe(10);
});

test("données insuffisantes refusées sans inventer de dégâts", () => {
  expect(() => rollNativeDamage({ mode: "DB", value: 1 }, source())).toThrow();
  expect(() =>
    rollNativeDamage({ mode: "VB", value: 1.5 }, source())
  ).toThrow();
});

test("2,5 DB : avantage indépendant, bonus et dernière explosion divisés par deux", () => {
  const r = rollNativeDamage(
    { ...db, value: 2.5 },
    source(),
    1,
    0,
    sequence(2, 5, 3, 6, 1, 2, 8, 3, 4, 2)
  );
  expect(r.retained).toEqual([5, 6, 8]);
  expect(r.explosions).toEqual([2]);
  expect(r.total).toBe(8 + 9 + (8 + 3 + 2) / 2);
  expect(r.critical).toBe(true);
});

test("DB : un raté n’annule pas les autres jets et le désavantage est répété", () => {
  const r = rollNativeDamage(
    { ...db, value: 1.5 },
    source(),
    0,
    1,
    sequence(1, 6, 3, 2, 7, 5)
  );
  expect(r.retained).toEqual([1, 2]);
  expect(r.total).toBe(2.5);
  expect(r.miss).toBe(false);
  expect(
    rollNativeDamage({ ...db, value: 0.5 }, source(), 0, 0, sequence(4)).total
  ).toBe(3.5);
});
