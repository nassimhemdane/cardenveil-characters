import { NativeObject } from "../../common/CardenveilNpc";
import { Dice } from "../Rules/Dice";

export interface NativeDamageResult {
  mode: string;
  formula: string;
  sides: number;
  dice: number[];
  retained: number[];
  explosions: number[];
  modifier: number;
  total: number;
  miss: boolean;
  critical: boolean;
  truncated: boolean;
  breakdown?: string[];
}
// Keep each weapon roll intact, including its bonus, miss and critical chain.
// A fractional final roll stays unrounded until the entire ability is resolved.
export function dbWeights(value: number, independent: boolean) {
  if (!Number.isFinite(value) || value < 0)
    throw new Error("Valeur de DB invalide.");
  if (!independent || value <= 1) return [value];
  if (value > 1000)
    throw new Error("Maximum de 1 000 jets de DB par composante.");
  return Array.from({ length: Math.ceil(value) }, (_, i) =>
    Math.min(1, value - i)
  );
}

export function sumDbRolls(
  value: number,
  weights: number[],
  rolls: NativeDamageResult[]
) {
  const first = rolls[0];
  const total = rolls.reduce(
    (sum, roll, i) => sum + weights[i] * roll.total,
    0
  );
  const formula = first.formula.replace(/^1 DB/, String(value) + " DB");
  const breakdown =
    rolls.length === 1 && value === 1
      ? first.breakdown || []
      : rolls.map((roll, i) => {
          const factor =
            weights[i] === 1
              ? ""
              : weights[i] === 0.5
              ? " ÷ 2"
              : " × " + weights[i];
          const status = roll.miss
            ? " · raté"
            : roll.critical
            ? " · critique"
            : "";
          return "Jet " + (i + 1) + " · " + roll.total + factor + status;
        });
  return {
    ...first,
    formula,
    total,
    breakdown,
    dice: rolls.flatMap(r => r.dice),
    retained: rolls.flatMap(r => r.retained),
    explosions: rolls.flatMap(r => r.explosions),
    miss: rolls.every(r => r.miss),
    critical: rolls.some(r => r.critical),
    truncated: rolls.some(r => r.truncated)
  };
}

const identifier = (value: any) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const finite = (value: any) =>
  typeof value === "number" && Number.isFinite(value);
export function discardedDice(dice: number[], retained: number[]) {
  const remaining = [...retained];
  return dice.filter(value => {
    const index = remaining.indexOf(value);
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
}

export function rollNativeDamage(
  component: NativeObject,
  npc: NativeObject,
  advantage = 0,
  disadvantage = 0,
  random = Math.random,
  independentDb = true
): NativeDamageResult {
  if (!finite(component.value) || component.value < 0)
    throw new Error("Valeur de dégâts non renseignée.");
  if (
    ![advantage, disadvantage].every(
      value => Number.isInteger(value) && value >= 0 && value <= 100
    )
  )
    throw new Error("Avantages et désavantages : entiers de 0 à 100 attendus.");
  const result: NativeDamageResult = {
    mode: component.mode,
    formula: "",
    sides: component.mode === "VB" ? 6 : 0,
    dice: [],
    retained: [],
    explosions: [],
    modifier: 0,
    total: 0,
    miss: false,
    critical: false,
    truncated: false
  };
  const edge = Math.trunc(advantage) - Math.trunc(disadvantage);
  const extra = Math.abs(edge) * 2;
  if (component.mode === "FIXED")
    return {
      ...result,
      formula: String(component.value),
      total: component.value
    };
  if (component.mode === "VB") {
    if (!Number.isInteger(component.value) || component.value + extra > 1000)
      throw new Error("Nombre de d6 VB invalide (1000 dés maximum par jet).");
    if (component.value === 0) return { ...result, formula: "0d6 VB" };
    const dice = Dice.RollDiceExpression(
      `${component.value + extra}d6`,
      size => Math.floor(random() * size) + 1
    ).Rolls;
    const retained =
      edge === 0
        ? dice
        : [...dice]
            .sort((a, b) => (edge > 0 ? b - a : a - b))
            .slice(0, component.value);
    return {
      ...result,
      formula: `${component.value}d6 VB`,
      dice,
      retained,
      total: retained.reduce((sum, value) => sum + value, 0)
    };
  }
  if (component.mode !== "DB") throw new Error("Mode de dégâts non reconnu.");
  if (independentDb && component.value > 1) {
    const weights = dbWeights(component.value, true);
    const rolls = weights.map(() =>
      rollNativeDamage(
        { ...component, value: 1 },
        npc,
        advantage,
        disadvantage,
        random,
        false
      )
    );
    return sumDbRolls(component.value, weights, rolls);
  }
  const weapon = (Array.isArray(npc.weapons) ? npc.weapons : []).find(
    item => item?.id === component.weaponId
  );
  if (!weapon)
    throw new Error(
      `Arme ${component.weaponId ?? "non renseignée"} introuvable.`
    );
  const match = String(weapon.de ?? "").match(/^(?:1?d)?(\d+)$/i);
  const sides = match ? Number(match[1]) : 0;
  result.sides = sides;
  if (sides < 2 || !Number.isInteger(sides) || extra > 1000)
    throw new Error("Dé d'arme non renseigné ou non reconnu.");
  const stat = npc.stats?.[identifier(weapon.caracteristique)];
  if (weapon.caracteristique && !finite(stat))
    throw new Error("Caractéristique de l'arme non renseignée.");
  if (weapon.bonusDegats != null && !finite(weapon.bonusDegats))
    throw new Error("Bonus de dégâts non numérique.");
  const modifier =
    (finite(stat) ? Math.floor((stat - 10) / 2) : 0) +
    (weapon.bonusDegats ?? 0);
  const dice = Dice.RollDiceExpression(
    `${1 + extra}d${sides}`,
    size => Math.floor(random() * size) + 1
  ).Rolls;
  const kept =
    edge > 0 ? Math.max(...dice) : edge < 0 ? Math.min(...dice) : dice[0];
  const missThreshold = npc.derived?.seuilMiss;
  if (!finite(missThreshold)) throw new Error("Seuil de Miss non renseigné.");
  const miss = kept <= missThreshold;
  const critical = !miss && kept === sides;
  const properties = (
    Array.isArray(weapon.proprietes) ? weapon.proprietes : []
  ).map(value =>
    identifier(typeof value === "object" ? value.nom ?? value.name : value)
  );
  const agile = properties.some(
    value => value.includes("agile") || value.includes("finesse")
  );
  const explosions: number[] = [];
  if (critical) {
    let die: number;
    do {
      die = Dice.RollDiceExpression(
        `1d${sides}`,
        size => Math.floor(random() * size) + 1
      ).Rolls[0];
      explosions.push(die);
    } while (die === sides && explosions.length < 100);
  }
  const total = miss
    ? 0
    : (kept +
        modifier +
        explosions.reduce(
          (sum, die) => sum + die + (agile ? modifier : 0),
          0
        )) *
      component.value;
  return {
    ...result,
    formula: `${component.value} DB (${weapon.nom ?? weapon.id})`,
    dice,
    retained: [kept],
    explosions,
    modifier,
    total: Math.max(0, total),
    miss,
    critical,
    truncated: explosions.length === 100 && explosions[99] === sides
  };
}

export function rollNativeCapacity(
  ability: NativeObject,
  npc: NativeObject,
  advantage = 0,
  disadvantage = 0,
  random = Math.random,
  independentDb = true
): NativeDamageResult[] {
  if (!Array.isArray(ability.damage)) return [];
  return ability.damage.map(component =>
    rollNativeDamage(
      component,
      npc,
      advantage,
      disadvantage,
      random,
      independentDb
    )
  );
}
