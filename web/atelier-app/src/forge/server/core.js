// Cœur de la Forge côté serveur (MCP ChatGPT) : les mêmes règles que l'éditeur, sans interface.
// Ce module est empaqueté par esbuild dans functions/_lib/forge-core.js au build du site.
import { parseImport } from '../model/io.js';
import { BLANK_ITEMS, createSheet, shortId, slugify, withDefaults } from '../model/sheet.js';
import { BLANK_NPC, CAPACITY_CODES, NPC_USAGES, SIZES, TIER_RULES, createNpc, slugifyNpc } from '../model/npc.js';
import { ASPECTS, RACES, RACE_MECHANICS, SKILLS, STATS, SUITS, USAGES } from '../reference/index.js';
import { ARCHETYPES, KINDS as CAPACITY_KINDS, bankExamples } from '../reference/capacityTemplates.js';
import { CREATURE_KINDS, creatureExamples } from '../reference/creatureTemplates.js';
import { NATURES } from '../rules/balance.js';
import { normalizeSheet, synchronization } from '../rules/sync.js';
import { npcChecklist, npcDiagnostics, npcPending } from '../rules/npc.js';
import { checklist, deviations } from '../rules/summary.js';

export const KIND = Object.freeze({ CHARACTER: 'character', CREATURE: 'creature' });

function setPath(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((node, key) => node[key], target)[last] = value;
}

/** Fiche vierge, pour que l'assistant parte de la bonne structure. */
export function blank(kind) {
  return kind === KIND.CREATURE ? createNpc() : createSheet();
}

/**
 * Valide puis complète une fiche comme le ferait la Forge :
 * structure (refus si invalide), valeurs par défaut, puis « Synchroniser » (calculs, bonus raciaux,
 * coûts des capacités) pour un personnage, ou règles du tier pour une créature.
 * Retourne { ok, kind, sheet, errors, applied, warnings, checklist }.
 */
export function prepare(input, expected = null) {
  const text = typeof input === 'string' ? input : JSON.stringify(input ?? null);
  const { sheets, errors } = parseImport(text, 'fiche');
  if (errors.length || sheets.length !== 1) {
    return { ok: false, errors: errors.length ? errors : ['Envoyez exactement une fiche (objet JSON), pas une liste.'] };
  }
  const [{ sheet, kind, notices }] = sheets;
  if (expected && kind !== expected) {
    return { ok: false, errors: [`La fiche est un ${kind === KIND.CREATURE ? 'PNJ (cardenveil-npc)' : 'personnage (rpsheet)'}, alors qu'un ${expected === KIND.CREATURE ? 'PNJ' : 'personnage'} était attendu.`] };
  }
  const now = new Date().toISOString();
  const applied = [];
  if (kind === KIND.CREATURE) {
    if (!sheet.id) sheet.id = `${slugifyNpc(sheet.identity?.nom) || 'creature'}-${shortId()}`;
    normalizeSheet(sheet, KIND.CREATURE);
    // Seules les valeurs absentes sont complétées ; une valeur choisie reste telle quelle.
    for (const item of npcPending(sheet, { onlyEmpty: true })) {
      setPath(sheet, item.path, item.value);
      applied.push(`${item.label} → ${item.value}`);
    }
    normalizeSheet(sheet, KIND.CREATURE);
    const diagnostics = npcDiagnostics(sheet);
    return {
      ok: true, kind, sheet, errors: [], notices, applied,
      warnings: diagnostics.filter(issue => issue.severity !== 'info').map(issue => issue.message),
      remarks: diagnostics.filter(issue => issue.severity === 'info').map(issue => issue.message),
      checklist: npcChecklist(sheet).map(item => ({ label: item.label, done: item.done, detail: item.detail ?? '' })),
    };
  }
  // Les éléments de liste incomplets (ex. capacité sans réductions) reçoivent leurs champs par défaut.
  for (const [list, item] of Object.entries(BLANK_ITEMS)) {
    if (Array.isArray(sheet[list])) sheet[list] = sheet[list].map(entry => (entry && typeof entry === 'object' && !Array.isArray(entry) ? withDefaults(entry, item) : entry));
  }
  if (!sheet.id) sheet.id = `${slugify(sheet.identity?.nom) || 'personnage'}-${shortId()}`;
  sheet.createdAt ||= now;
  sheet.updatedAt = now;
  normalizeSheet(sheet, KIND.CHARACTER);
  for (const change of synchronization(sheet)) {
    setPath(sheet, change.path, change.value);
    applied.push(`${change.label} → ${change.value}`);
  }
  normalizeSheet(sheet, KIND.CHARACTER);
  return {
    ok: true, kind, sheet, errors: [], notices, applied,
    warnings: deviations(sheet).map(issue => issue.message),
    remarks: [],
    checklist: checklist(sheet).map(item => ({ label: item.label, done: item.done, detail: item.detail ?? '' })),
  };
}

/** Référentiel des règles de création, par sujet. */
export const REFERENCE_TOPICS = ['personnage', 'races', 'competences', 'capacites', 'creature', 'capacites-creature'];

export function reference(topic) {
  switch (topic) {
    case 'personnage':
      return {
        regles: [
          'Tout arrondi se fait à l\'inférieur.',
          'Caractéristiques : 52 points répartis entre force, agilite, esprit et social, valeurs paires de 0 à 18 avant bonus racial.',
          'PV max = 60 + 5 × Force.',
          'Les valeurs dérivées (PV, initiative, parade, mouvement, bonus de compétence, coûts réduits des capacités) sont recalculées par la Forge : inutile de les calculer.',
          '4 aspects narratifs ; background et objectif dans narrative.',
          'Capacités : nom, description, usage, coût de base (cost.base) et couleur (cost.color : spade, heart, diamond, club).',
        ],
        caracteristiques: STATS,
        couleurs: SUITS,
        usages: USAGES,
        aspects: ASPECTS,
        archetypes: ARCHETYPES.map(({ id, label, description }) => ({ id, label, description })),
        ficheVierge: blank(KIND.CHARACTER),
      };
    case 'races':
      return RACES.map(race => ({ ...race, mecanique: RACE_MECHANICS[race.id] ?? null }));
    case 'competences':
      return SKILLS;
    case 'capacites':
      return CAPACITY_KINDS.map(kind => ({ id: kind.id, nom: kind.name, couleur: kind.color, usage: kind.usage, valeur: kind.value, sauvegarde: kind.save, description: kind.text, nuances: kind.angle, exemples: bankExamples(kind) }));
    case 'creature':
      return {
        regles: [
          'Format natif cardenveil-npc (templateId « cardenveil-npc », schemaVersion 1).',
          'Le tier fixe le gabarit : 1 Sbire, 2 Mineur, 3 Standard, 4 Majeur, 5 Boss, 6 Calamité.',
          'Les ressources, ruptures, pioche et PV manquants sont complétés selon le tier ; les valeurs fournies sont conservées.',
          'Capacités : un code AT (attaque gratuite), R1-R3 (assaut) ou N1-N3 (manœuvre) ; le coût et la couleur en découlent.',
          'Armure de 0 à 8 ; un Totem seulement à partir du T4.',
          'Tout arrondi se fait à l\'inférieur.',
        ],
        tiers: TIER_RULES,
        codes: CAPACITY_CODES,
        usages: NPC_USAGES,
        tailles: SIZES,
        natures: NATURES,
        ficheVierge: structuredClone(BLANK_NPC),
      };
    case 'capacites-creature':
      return CREATURE_KINDS.map(kind => ({ id: kind.id, nom: kind.name, code: kind.code, usage: kind.usage, tierMin: kind.minTier, degats: kind.damage ?? null, description: kind.text, nuances: kind.angle, conseil: kind.tip, exemples: creatureExamples(kind) }));
    default:
      return null;
  }
}
