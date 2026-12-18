export interface CardenveilConditionDefinition {
  id: string;
  name: string;
  category: "physique" | "mental" | "elementaire" | "autre";
  description: string;
}

export const CardenveilConditions: CardenveilConditionDefinition[] = [
  ["a-terre", "À terre", "physique"], ["downed", "Downed", "physique"],
  ["paralyse", "Paralysé", "physique"], ["petrifie", "Pétrifié", "physique"],
  ["gele", "Gelé", "elementaire"], ["sommeil", "Sommeil", "mental"],
  ["stun", "Stun", "physique"], ["immobilise", "Immobilisé", "physique"],
  ["fatigue", "Fatigué", "physique"], ["aveugle", "Aveuglé", "physique"],
  ["assourdi", "Assourdi", "physique"], ["agrippe", "Agrippé", "physique"],
  ["ralenti", "Ralenti", "physique"], ["apeure", "Apeuré", "mental"],
  ["provoque", "Provoqué", "mental"], ["charme", "Charmé", "mental"],
  ["domine", "Dominé", "mental"], ["malediction", "Malédiction", "autre"],
  ["hexe", "Hexé", "autre"], ["desoriente", "Désorienté", "mental"],
  ["erosion", "Érosion", "autre"], ["expose", "Exposé", "autre"]
].map(([id, name, category]) => ({ id, name, category: category as CardenveilConditionDefinition["category"], description: "" }));

export const FindCardenveilCondition = (id: string) =>
  CardenveilConditions.find(condition => condition.id === id);
