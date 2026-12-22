// Assistant Gemini de la Forge (préparation d'un personnage pour le site).
// POST { task: "metadata", sheet }  → résumés, difficulté et classes du catalogue (même consigne que
//                                     scripts/fill_catalog_metadata.py)
// POST { task: "annotate", sheet }  → étape 1 des pictogrammes : annotation ontologique V0.4 de chaque
//                                     capacité (contrat cardenveil-picto/1.0). Aucun pictogramme ici :
//                                     l'étape 2 (picto_model) tourne dans la Forge à partir de cette annotation.
// POST { task: "ability", text, sheet? } → capacité écrite en langage naturel traduite dans le formalisme de
//                                     l'ontologie V0.4 (schéma universel, profil cardenveil), vérifiée sans modèle,
//                                     puis rédigée en capacité Cardenveil à partir de ce formel (coût de base 10).
// Protégé par le mot de passe de publication ; utilise la clé Gemini du site (palier gratuit confirmé).
import DATA from '../_lib/forge-ai-data.js';
import ABILITY from '../_lib/forge-ability-data.js';
import { abilityErrors, completeAbility } from '../_lib/ability-validate.js';
import { samePassword } from './publish.js';

export const MODEL = 'gemini-3.1-flash-lite';
const MAX_BODY = 600 * 1024;
const CONCEPTS = new Set(DATA.concepts);
const FAMILIES = new Set(DATA.families);
const DAMAGE_TYPES = new Set(DATA.damageTypes);
const SUITS = new Set(['heart', 'diamond', 'club', 'spade']);
const ROLES = new Set(['primary', 'secondary', 'contextual']);

const reply = (value, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

class AiError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env, fetch);
  } catch (error) {
    if (error instanceof AiError) return reply({ error: error.message }, error.status);
    console.error('Assistant Forge', error?.message);
    return reply({ error: 'Réponse de Gemini indisponible ou non vérifiable. Réessayez.' }, 503);
  }
}

const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const text = value => (typeof value === 'string' ? value : value == null ? '' : String(value));

/** Fiche envoyée à Gemini pour le résumé : sans images ni données propres au site. */
export function metadataInput(sheet) {
  const copy = structuredClone(sheet ?? {});
  delete copy.portrait;
  for (const key of ['catalog', 'download', 'printUrl', 'pageUrl']) delete copy[key];
  if (copy.totem && typeof copy.totem === 'object') delete copy.totem.image;
  for (const capacity of copy.capacities ?? []) if (capacity && typeof capacity === 'object') delete capacity.image;
  return copy;
}

/** Capacités et totem à annoter, au format des entrées du pipeline (inputs_all/*.json). */
export function annotationInput(sheet, id) {
  const items = (sheet?.capacities ?? []).map((capacity, index) => ({
    ability_id: `${id}:capacity:${index + 1}`,
    kind: 'ability',
    name: text(capacity?.name),
    description: text(capacity?.description),
    value: [capacity?.value?.main, capacity?.value?.bonus].map(text).filter(Boolean).join(' · ') || text(typeof capacity?.value === 'string' ? capacity.value : ''),
    card_suit: SUITS.has(capacity?.cost?.color) ? capacity.cost.color : null,
    incantation: text(capacity?.incantation),
    save: text(capacity?.save),
    usage: text(capacity?.usage),
  })).filter(item => item.name || item.description);
  const totem = sheet?.totem;
  if (totem && (text(totem.nom) || text(totem.description))) {
    items.push({ ability_id: `${id}:totem:1`, kind: 'totem', name: text(totem.nom), description: text(totem.description), card_suit: null });
  }
  return { character: id, items };
}

/** Contrôle et corrige l'annotation de Gemini selon le contrat (comme check_annotation.py). */
export function normalizeAnnotation(raw, input) {
  const byId = new Map((Array.isArray(raw?.items) ? raw.items : []).map(item => [item?.ability_id, item]));
  const warnings = [];
  const items = input.items.map(source => {
    const answer = byId.get(source.ability_id) ?? {};
    const seen = new Set();
    let themes = (Array.isArray(answer.themes) ? answer.themes : [])
      .filter(theme => CONCEPTS.has(theme?.concept) && !seen.has(theme.concept) && seen.add(theme.concept))
      .map(theme => ({
        concept: theme.concept,
        role: ROLES.has(theme.role) ? theme.role : 'secondary',
        confidence: theme.confidence === 'explicit' ? 'explicit' : 'inferred',
      }))
      .map(theme => (theme.concept.startsWith('marker.') && theme.role === 'primary' ? { ...theme, role: 'secondary' } : theme))
      .slice(0, 7);
    const primaries = themes.filter(theme => theme.role === 'primary');
    if (primaries.length > 2) themes = themes.map(theme => (theme.role === 'primary' && primaries.indexOf(theme) >= 2 ? { ...theme, role: 'secondary' } : theme));
    if (!primaries.length) {
      const promoted = themes.find(theme => !theme.concept.startsWith('marker.'));
      if (promoted) promoted.role = 'primary';
    }
    if (!themes.some(theme => !theme.concept.startsWith('marker.'))) warnings.push(`${source.name || source.ability_id} : aucun concept utilisable.`);
    const families = (Array.isArray(answer.families) ? answer.families : []).filter(family => FAMILIES.has(family)).slice(0, 3);
    return {
      ability_id: source.ability_id,
      card_suit: source.card_suit ?? null,
      families: families.length ? families : ['offense'],
      damage_type: DAMAGE_TYPES.has(answer.damage_type) ? answer.damage_type : null,
      themes,
    };
  });
  return {
    annotation: { contract: 'cardenveil-picto/1.0', ontology_version: DATA.ontologyVersion, character: input.character, annotator: `gemini:${MODEL}`, items },
    warnings,
  };
}

/** Résumés d'une ligne, difficulté par pas de 0,5 entre 0,5 et 5, classes du vocabulaire imposé. */
export function normalizeMetadata(raw) {
  const difficulty = Number(raw?.difficulty);
  const valid = Number.isFinite(difficulty) && difficulty >= 0.5 && difficulty <= 5 && Number.isInteger(difficulty * 2);
  const classes = [...new Set((Array.isArray(raw?.class) ? raw.class : []).filter(value => DATA.classVocabulary.includes(value)))];
  return {
    loreSummary: oneLine(raw?.loreSummary),
    gameplaySummary: oneLine(raw?.gameplaySummary),
    difficulty: valid ? difficulty : null,
    creator: oneLine(raw?.creator),
    class: classes,
  };
}

const METADATA_SCHEMA = {
  type: 'object',
  properties: {
    loreSummary: { type: 'string' },
    gameplaySummary: { type: 'string' },
    difficulty: { type: ['number', 'null'] },
    creator: { type: 'string' },
    class: { type: 'array', items: { type: 'string', enum: DATA.classVocabulary } },
  },
  required: ['loreSummary', 'gameplaySummary', 'difficulty', 'creator', 'class'],
};

const ANNOTATION_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ability_id: { type: 'string' },
          families: { type: 'array', items: { type: 'string', enum: DATA.families } },
          damage_type: { type: ['string', 'null'] },
          themes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                concept: { type: 'string' },
                role: { type: 'string', enum: ['primary', 'secondary', 'contextual'] },
                confidence: { type: 'string', enum: ['explicit', 'inferred'] },
              },
              required: ['concept', 'role', 'confidence'],
            },
          },
        },
        required: ['ability_id', 'families', 'damage_type', 'themes'],
      },
    },
  },
  required: ['items'],
};

const FORMAL_BRIEF = `Tu traduis une capacité du JDR Cardenveil, écrite en langage naturel, dans le formalisme de l'ontologie
Cardenveil V0.4 (schéma universel, profil « cardenveil »). Tu produis UNIQUEMENT l'objet JSON « capacité » décrit
par la grammaire ci-dessous : {name, activation, parameters, program, unresolved, families}.

Règles :
- N'utilise que les formes de la grammaire, les opérations, propriétés et événements listés, et les termes du profil
  cardenveil ({"profile":"cardenveil","domain":…,"id":…}). N'invente aucun identifiant.
- Chaque nœud du programme a un « id » unique (n1, n2…). Les cibles d'une zone se parcourent avec for_each (bind),
  les jets de sauvegarde avec un nœud check (success / failure), les déclencheurs avec activation.trigger ou un nœud on.
- Les dégâts « de base » de Cardenveil s'écrivent {"kind":"ref","ref":"ability.base_damage"} ; des dés s'écrivent
  {"kind":"dice","count":…,"sides":…} ; un modificateur de caractéristique {"kind":"ref","ref":"attribute.modifier"}.
- Les distances sont en mètres. Une durée « pendant N tours » s'écrit {"kind":"fixed","amount":{"kind":"constant","value":N},
  "unit":"turn","anchor":"target_turn"} sur l'effet concerné ; « jusqu'à la fin de mon prochain tour » s'écrit
  {"kind":"until","end_event":"turn_end","anchor":"caster_turn"}. Un état infligé sans durée dans le texte n'a pas de duration.
- Un événement (activation.trigger, on.event, prevent/redirect.event) est un identifiant simple de la liste, jamais un terme.
- Ce que le texte ne dit pas, tu ne l'ajoutes pas. Une clause impossible à exprimer exactement va dans « unresolved » :
  chaque entrée est la clause du texte, recopiée mot pour mot, jamais une explication ni un commentaire sur le formalisme.
  Un arbitrage du MJ devient une opération « manual » avec une note.
- « name » : le nom donné par l'utilisateur, sinon un nom court en français.
- Réponds uniquement avec le JSON, sans Markdown.`;

const RENDER_BRIEF = `Tu rédiges une capacité de fiche de personnage Cardenveil à partir de sa forme FORMELLE (ontologie V0.4).
La forme formelle fait foi : la description doit dire exactement ce qu'elle contient — cibles, zone, jets, dégâts,
états, durées, déclencheurs — sans rien ajouter ni retirer. Le texte d'origine ne sert qu'au ton et à l'ambiance.
Style des fiches : deuxième personne ou impératif, phrases courtes, distances en mètres, termes de règles Cardenveil
(Dégâts de base, Mod Esprit, Désavantage, Concentration…). Les clauses « unresolved » sont des passages du texte que
le formalisme n'exprime pas : reprends leur sens en langage de fiche. Ne parle jamais du formalisme, de l'ontologie ni
de ce qui n'a pas pu être exprimé.
- usage : Action, Bonus action, Réaction, ou Passif (si aucune action n'est consommée).
- color : l'enseigne de carte la plus cohérente selon sa fonction habituelle.
- incantation : la caractéristique qui lance la capacité (Force, Agilité, Esprit ou Social).
- value.main : la valeur principale telle qu'on l'écrit sur une fiche (« Dégâts de base », « 3d6 feu », « X » si aucune).
- save : la compétence de sauvegarde et son effet en cas de réussite (« Athlétisme Moitié dégâts »), ou « X ».`;

const CAPACITY_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    description: { type: 'string' },
    usage: { type: 'string', enum: ['Action', 'Bonus action', 'Réaction', 'Passif'] },
    color: { type: 'string', enum: ['heart', 'diamond', 'club', 'spade'] },
    incantation: { type: 'string', enum: ['Force', 'Agilité', 'Esprit', 'Social'] },
    value: { type: 'object', properties: { main: { type: 'string' }, bonus: { type: 'string' } }, required: ['main', 'bonus'] },
    save: { type: 'string' },
  },
  required: ['name', 'description', 'usage', 'color', 'incantation', 'value', 'save'],
};
const MAX_TEXT = 4000;

const formalSystem = () => [
  FORMAL_BRIEF,
  `# Grammaire\n${ABILITY.grammar}`,
  `# Vocabulaire Cardenveil\n${ABILITY.vocabulary}`,
  '# Exemples',
  ...ABILITY.examples.map(example => `Texte : ${example.text}\nJSON : ${JSON.stringify(example.formal)}`),
].join('\n\n');

const ACTION_LABELS = { action: 'Action', bonus_action: 'Bonus action', reaction: 'Réaction', movement: 'Mouvement', legendary_action: 'Action légendaire', legendary_reaction: 'Réaction légendaire', lair_action: 'Action d’antre' };

/** Utilisation lue dans le formel (coût d'activation, concentration), ou null si le formel ne le dit pas. */
export function usageFromFormal(ability) {
  const activation = ability?.activation ?? {};
  const labels = [...new Set((activation.costs ?? []).map(cost => ACTION_LABELS[cost?.action?.id]).filter(Boolean))];
  let usage = labels.join(' / ');
  if (!usage && ['passive', 'automatic'].includes(activation.mode)) usage = 'Passif';
  if (!usage) return null;
  return activation.concentration === true ? `${usage} / Concentration` : usage;
}

/** Capacité de fiche (rpsheet) : champs rédigés + coût de base 10 (réductions calculées par la Forge). */
export function capacityFromRender(raw) {
  const text = value => (typeof value === 'string' ? value.trim() : '');
  const usage = ['Action', 'Bonus action', 'Réaction', 'Passif'].includes(raw?.usage) ? raw.usage : 'Action';
  return {
    name: text(raw?.name) || 'Nouvelle capacité',
    description: text(raw?.description),
    value: { main: text(raw?.value?.main) || 'X', bonus: text(raw?.value?.bonus) },
    usage,
    incantation: ['Force', 'Agilité', 'Esprit', 'Social'].includes(raw?.incantation) ? raw.incantation : 'Esprit',
    save: text(raw?.save) || 'X',
    color: SUITS.has(raw?.color) ? raw.color : 'spade',
  };
}

async function translateAbility(env, fetchImpl, text, context) {
  const system = formalSystem();
  const user = `${context ? `Contexte (personnage) : ${context}\n` : ''}Capacité à traduire :\n${text}`;
  let formal = await gemini(env, fetchImpl, { system, user, maxOutputTokens: 8000 });
  let ability = completeAbility(formal, 'capacite');
  let errors = abilityErrors(ability, ABILITY);
  let repaired = false;
  if (errors.length) {
    repaired = true;
    formal = await gemini(env, fetchImpl, {
      system,
      user: `${user}\n\nTa traduction précédente :\n${JSON.stringify(formal)}\n\nElle ne respecte pas l'ontologie :\n- ${errors.slice(0, 25).join('\n- ')}\n\nCorrige-la et renvoie le JSON complet.`,
      maxOutputTokens: 8000,
    });
    ability = completeAbility(formal, 'capacite');
    errors = abilityErrors(ability, ABILITY);
  }
  return { ability, errors, repaired };
}

async function gemini(env, fetchImpl, { system, user, schema, maxOutputTokens }) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(env.GEMINI_API_KEY).trim() },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0, maxOutputTokens, responseMimeType: 'application/json', ...(schema ? { responseJsonSchema: schema } : {}) },
    }),
  });
  if (response.status === 429) throw new AiError('Quota gratuit de Gemini atteint. Réessayez plus tard.', 429);
  if (!response.ok) throw new AiError('Gemini est temporairement indisponible.', 503);
  const data = await response.json();
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new AiError('Réponse de Gemini incomplète. Réessayez.', 503);
  const output = (candidate.content?.parts ?? []).filter(part => !part.thought).map(part => part.text ?? '').join('');
  try { return JSON.parse(output); } catch { throw new AiError('Réponse de Gemini illisible. Réessayez.', 503); }
}

export async function handle(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return reply({}, 403);
  const configured = Boolean(env.GEMINI_API_KEY && env.GEMINI_FREE_TIER_CONFIRMED === '1' && env.FORGE_PUBLISH_PASSWORD);
  if (request.method === 'GET') return reply({ configured });
  if (request.method !== 'POST') return reply({}, 405);
  if (!configured) throw new AiError('L’assistant n’est pas configuré sur ce site (clé Gemini ou mot de passe de publication).', 503);
  const password = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!(await samePassword(password, env.FORGE_PUBLISH_PASSWORD))) throw new AiError('Mot de passe de publication incorrect.', 401);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) throw new AiError('Fiche trop volumineuse.', 413);
  const body = await request.text();
  if (body.length > MAX_BODY) throw new AiError('Fiche trop volumineuse.', 413);
  let payload;
  try { payload = JSON.parse(body); } catch { throw new AiError('JSON invalide.'); }
  const sheet = payload?.sheet;
  if (payload?.task === 'ability') {
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    if (!text) throw new AiError('Décrivez la capacité.');
    if (text.length > MAX_TEXT) throw new AiError(`Texte trop long (${MAX_TEXT} caractères au plus).`);
    const context = sheet?.identity ? [sheet.identity.nom, sheet.identity.race].filter(Boolean).join(', ') : '';
    const { ability, errors, repaired } = await translateAbility(env, fetchImpl, text, context);
    const rendered = await gemini(env, fetchImpl, {
      system: `${RENDER_BRIEF}\n\nEnseignes : ${ABILITY.cardSuits.map(suit => `${suit.id} (${suit.fr}) : ${suit.usage}`).join(' ; ')}\n\n`
        + `Exemples de capacités publiées :\n${ABILITY.styleExamples.map(example => JSON.stringify(example)).join('\n')}`,
      user: `Forme formelle :\n${JSON.stringify(ability)}\n\nTexte d'origine (ton seulement) :\n${text}`,
      schema: CAPACITY_SCHEMA,
      maxOutputTokens: 2000,
    });
    const capacity = capacityFromRender(rendered);
    capacity.usage = usageFromFormal(ability) ?? capacity.usage;
    return reply({ ability, errors, repaired, capacity, model: MODEL });
  }
  if (!sheet || typeof sheet !== 'object' || typeof sheet.identity !== 'object') throw new AiError('Fiche invalide.');

  if (payload.task === 'metadata') {
    const raw = await gemini(env, fetchImpl, {
      system: DATA.catalogPrompt,
      user: `Fiche JSON canonique :\n${JSON.stringify(metadataInput(sheet))}`,
      schema: METADATA_SCHEMA,
      maxOutputTokens: 1200,
    });
    return reply({ metadata: normalizeMetadata(raw), vocabulary: DATA.classVocabulary, model: MODEL });
  }
  if (payload.task === 'annotate') {
    const id = /^[a-z0-9][a-z0-9-]{0,63}$/.test(payload.id ?? '') ? payload.id : 'personnage';
    const input = annotationInput(sheet, id);
    if (!input.items.length) throw new AiError('Aucune capacité à annoter.');
    const raw = await gemini(env, fetchImpl, {
      system: DATA.annotatePrompt,
      user: `Capacités à annoter (personnage ${id}) :\n${JSON.stringify(input.items)}`,
      schema: ANNOTATION_SCHEMA,
      maxOutputTokens: 8000,
    });
    return reply({ ...normalizeAnnotation(raw, input), model: MODEL });
  }
  throw new AiError('Tâche inconnue.');
}
