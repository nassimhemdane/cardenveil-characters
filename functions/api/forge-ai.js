// Assistant Gemini de la Forge (préparation d'un personnage pour le site).
// POST { task: "metadata", sheet }  → résumés, difficulté et classes du catalogue (même consigne que
//                                     scripts/fill_catalog_metadata.py)
// POST { task: "annotate", sheet }  → étape 1 des pictogrammes : annotation ontologique V0.4 de chaque
//                                     capacité (contrat cardenveil-picto/1.0). Aucun pictogramme ici :
//                                     l'étape 2 (picto_model) tourne dans la Forge à partir de cette annotation.
// Protégé par le mot de passe de publication ; utilise la clé Gemini du site (palier gratuit confirmé).
import DATA from '../_lib/forge-ai-data.js';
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

async function gemini(env, fetchImpl, { system, user, schema, maxOutputTokens }) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(env.GEMINI_API_KEY).trim() },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0, maxOutputTokens, responseMimeType: 'application/json', responseJsonSchema: schema },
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
