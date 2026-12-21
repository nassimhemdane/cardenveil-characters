// Cœur de la Forge côté serveur (MCP ChatGPT) : les mêmes règles que l'éditeur, sans interface.
// Ce module est empaqueté par esbuild dans functions/_lib/forge-core.js au build du site.
import { parseImport } from '../model/io.js';
import { BLANK_ITEMS, createSheet, shortId, slugify, withDefaults } from '../model/sheet.js';
import { BLANK_NPC, CAPACITY_CODES, NPC_USAGES, SIZES, TIER_RULES, createNpc, slugifyNpc } from '../model/npc.js';
import { ASPECTS, RACES, RACE_MECHANICS, SKILLS, STATS, SUITS, USAGES } from '../reference/index.js';
import { ARCHETYPES, KINDS as CAPACITY_KINDS, bankExamples } from '../reference/capacityTemplates.js';
import { CREATURE_KINDS, creatureExamples } from '../reference/creatureTemplates.js';
import { NATURES, applyAbstract, capacityBalance, effectiveNature, offensiveBudget, vitality } from '../rules/balance.js';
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
/** Budget de chaque capacité sur le profil abstrait (catégorisation cachée comprise). */
export function balanceReport(npc) {
  const life = vitality(npc);
  const offensive = offensiveBudget(npc);
  return {
    pv: life ? { budgetVitalite: life.budget, correction: life.correction, pvMax: life.final } : null,
    budgetOffensif: offensive.defined ? { ...offensive.units, global: offensive.global } : null,
    capacites: (npc.capacities ?? []).map(capacity => {
      const { nature, inferred } = effectiveNature(capacity);
      const balance = capacityBalance(npc, capacity);
      return {
        nom: capacity.name, code: capacity.code, usage: capacity.usage,
        nature: nature.id, natureDeduite: inferred, partOffensive: nature.share,
        budgetD6: balance ? Math.round(balance.theoretical * 100) / 100 : null,
        valeur: capacity.damage?.[0]?.value ?? null, mode: capacity.damage?.[0]?.mode ?? null,
      };
    }),
  };
}

export function prepare(input, expected = null, { equilibrer = true } = {}) {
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
    // Équilibrage sur le profil abstrait : PV, valeur des dégâts (damage[].value) et DC.
    if (equilibrer || sheet.abstract?.equilibrageAuto === true) {
      for (const change of applyAbstract(sheet, { createDamage: true })) applied.push(`Profil abstrait : ${change.label}`);
      normalizeSheet(sheet, KIND.CREATURE);
    }
    const diagnostics = npcDiagnostics(sheet);
    return {
      ok: true, kind, sheet, errors: [], notices, applied,
      warnings: diagnostics.filter(issue => issue.severity !== 'info').map(issue => issue.message),
      remarks: diagnostics.filter(issue => issue.severity === 'info').map(issue => issue.message),
      checklist: npcChecklist(sheet).map(item => ({ label: item.label, done: item.done, detail: item.detail ?? '' })),
      balance: balanceReport(sheet),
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
export const REFERENCE_TOPICS = ['personnage', 'races', 'competences', 'capacites', 'creature', 'capacites-creature', 'equilibrage'];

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
    case 'equilibrage':
      return {
        regles: [
          'Profil abstrait (abstract) : equivalentPj, budgetVitalite, regenerationParRound, reductionDegats (0 à 1), reductionRounds, budgetOffensif.action / bonusAction / reaction (d6 par utilisation). Budget global = A × bA + BA × bBA + 0,5 × R × bR.',
          'Budget de caractéristiques = 45 + niveau ; chaque caractéristique entre 6 et 24.',
          'PV max = budget de vitalité − ½ × (3 × régénération par round) − ½ × (50 × équivalent joueurs × réduction × rounds), arrondi à l\'inférieur.',
          'Budget d\'une capacité = budget unitaire de sa ressource × multiplicateur du code (AT 0,75 ; rang 1 ×1 ; rang 2 ×1,3 ; rang 3 ×1,6) × part offensive de sa nature.',
          'Nature (capacities[].nature) : degats 100 %, soft-cc 50 %, hard-cc 0 %, protection 0 %, soin (coût double : moitié du budget en soin), utilitaire 0 %. Sans nature, elle est déduite du texte (catégorisation cachée).',
          'Catégorie attendue : dégâts purs → R ; dégâts et contrôle léger en Action → R ; contrôle léger en Bonus Action, contrôle lourd, protection, utilitaire → N. Coûts 2 / 5 / 9.',
          'La valeur des dégâts est écrite dans capacities[].damage[0].value : en DB (multiples de 0,5, d\'après l\'espérance réelle de l\'arme : Miss, explosions, Finesse) pour une attaque d\'arme, en VB (nombre entier de d6) sinon.',
          'DC d\'une sauvegarde = valeur de la caractéristique associée (incantation), pas son modificateur.',
          'Avec abstract.equilibrageAuto = true, la Forge garde PV, dégâts et DC synchronisés à chaque modification.',
        ],
        natures: NATURES.map(({ id, label, share, heal }) => ({ id, label, partOffensive: share, soin: Boolean(heal) })),
        exemple: { abstract: { equivalentPj: 3, budgetVitalite: 800, regenerationParRound: 0, budgetOffensif: { action: 13, bonusAction: 8, reaction: 12 }, equilibrageAuto: true } },
      };
    case 'capacites-creature':
      return CREATURE_KINDS.map(kind => ({ id: kind.id, nom: kind.name, code: kind.code, usage: kind.usage, tierMin: kind.minTier, degats: kind.damage ?? null, description: kind.text, nuances: kind.angle, conseil: kind.tip, exemples: creatureExamples(kind) }));
    default:
      return null;
  }
}
