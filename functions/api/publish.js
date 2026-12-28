// Publication sur le site depuis la Forge.
// Les archives Final/<id>.zip sont écrites dans le dépôt GitHub en un seul commit ;
// Cloudflare Pages reconstruit alors le site (catalogue, fiches A4, téléchargements, Initiative).
//
// GET                         { configured } ; avec Authorization : vérifie le mot de passe
// POST ?step=blob             corps {"encoding":"base64","content":"…"} transmis tel quel à GitHub → { sha }
// POST                        { items: [{ id, mode: "add"|"overwrite", blob, name }] } → commit
//
//   Une créature remplace `blob` par `npc` (fiche cardenveil-npc) et `portrait` facultatif { blob, extension } :
//   elle est écrite dans web/bestiaire/forge/<id>.json et rejoint le bestiaire. Son résumé et ses pictogrammes
//   (metadata, pictos) vont dans web/bestiaire/preparation.json : la fiche native reste sans champ ajouté.
//
// Secrets Cloudflare : FORGE_PUBLISH_PASSWORD, GITHUB_TOKEN (droit « Contents: write » sur le dépôt).
// Facultatif : GITHUB_REPO (défaut nassimhemdane/cardenveil-characters), GITHUB_BRANCH (défaut main).

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHA_PATTERN = /^[a-f0-9]{40}$/;
const MAX_ARCHIVE = 24 * 1024 * 1024; // base64 d'une archive, environ 18 Mo d'images
const MAX_ITEMS = 40;
const METADATA_FILE = 'web/catalog-metadata.json';
const PICTOS_FILE = 'web/public/pictos/mapping.json';
const ICON_PATTERN = /^\/pictos\/bank\/[a-z0-9-]+--[a-z0-9-]+\.svg$/;
const BADGE_PATTERN = /^\/pictos\/badges\/[a-z0-9-]+\.svg$/;
const line = (value, size = 600) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, size);

/** Fiche du catalogue (résumés, difficulté, classes) préparée dans la Forge. */
export function cleanMetadata(value, vocabulary) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PublishError('Résumé du catalogue invalide.');
  const difficulty = value.difficulty == null ? null : Number(value.difficulty);
  if (difficulty !== null && !(difficulty >= 0.5 && difficulty <= 5 && Number.isInteger(difficulty * 2))) throw new PublishError('Difficulté invalide.');
  const classes = Array.isArray(value.class) ? value.class : [];
  if (classes.some(item => !vocabulary.includes(item))) throw new PublishError('Classe inconnue.');
  return { loreSummary: line(value.loreSummary), gameplaySummary: line(value.gameplaySummary), difficulty, creator: line(value.creator, 120), class: [...new Set(classes)] };
}

/** Pictogrammes choisis par picto_model dans la Forge (clé : numéro de capacité ou « totem »). */
export function cleanPictos(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PublishError('Pictogrammes invalides.');
  const entries = Object.entries(value);
  if (entries.length > 60) throw new PublishError('Trop de pictogrammes.');
  return Object.fromEntries(entries.map(([key, entry]) => {
    if (!/^(\d{1,2}|totem)$/.test(key) || !ICON_PATTERN.test(entry?.icon ?? '') || (entry.badge != null && !BADGE_PATTERN.test(entry.badge))) {
      throw new PublishError('Pictogramme invalide.');
    }
    return [key, { name: line(entry.name, 200), icon: entry.icon, badge: entry.badge ?? null, credit: line(entry.credit, 200) }];
  }));
}

const CREATURE_DIR = 'web/bestiaire/forge';
const PREPARATION_FILE = 'web/bestiaire/preparation.json';
const PORTRAIT_DIR = 'bestiaire-assets/forge';
const RESERVED_IDS = new Set(['index', 'all', 'improved-initiative']); // fichiers de /data/bestiaire/
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Créature publiée dans le bestiaire : champs indispensables à la fiche, et aucune image intégrée au JSON. */
export function cleanCreature(item) {
  const npc = item.npc;
  if (!isObject(npc) || npc.templateId !== 'cardenveil-npc' || !isObject(npc.identity) || !isObject(npc.stats) || !isObject(npc.derived)) throw new PublishError('Créature invalide.');
  const label = line(npc.identity.nom, 80);
  if (!label) throw new PublishError('Créature sans nom.');
  if (RESERVED_IDS.has(item.id)) throw new PublishError(`Identifiant réservé : ${item.id}`);
  if (!Number.isInteger(npc.identity.tier) || npc.identity.tier < 1 || npc.identity.tier > 6) throw new PublishError(`${label} : tier manquant.`);
  if (!Number.isFinite(npc.identity.niveau) || !Number.isFinite(npc.derived.pvMax)) throw new PublishError(`${label} : niveau ou PV manquants.`);
  if (['force', 'agilite', 'esprit', 'social'].some(key => !Number.isFinite(npc.stats[key]))) throw new PublishError(`${label} : caractéristiques incomplètes.`);
  let portrait = typeof npc.portrait === 'string' && npc.portrait.startsWith('/bestiaire-assets/') ? npc.portrait : null;
  if (item.portrait != null) {
    if (!SHA_PATTERN.test(item.portrait.blob ?? '') || !/^(png|jpg|webp|gif)$/.test(item.portrait.extension ?? '')) throw new PublishError(`${label} : portrait invalide.`);
    portrait = `/${PORTRAIT_DIR}/${item.id}.${item.portrait.blob.slice(0, 10)}.${item.portrait.extension}`;
  }
  const text = JSON.stringify({ ...npc, id: item.id, portrait }, null, 1) + '\n';
  if (text.length > 400_000 || /"data:/.test(text)) throw new PublishError(`${label} : fiche trop volumineuse.`);
  return { text, portrait };
}

function decodeBase64Text(content) {
  const binary = atob(String(content).replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

const reply = (value, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

class PublishError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env, fetch);
  } catch (error) {
    if (error instanceof PublishError) return reply({ error: error.message }, error.status);
    console.error('Publication Forge', error);
    return reply({ error: 'Erreur pendant la publication.' }, 500);
  }
}

const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Comparaison à temps constant (sur les empreintes, de longueur fixe). */
export async function samePassword(given, expected) {
  if (typeof given !== 'string' || typeof expected !== 'string' || !expected) return false;
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

function github(env, fetchImpl) {
  const repo = env.GITHUB_REPO || 'nassimhemdane/cardenveil-characters';
  const base = `https://api.github.com/repos/${repo}`;
  return {
    repo,
    branch: env.GITHUB_BRANCH || 'main',
    async call(path, { method = 'GET', body, raw } = {}) {
      const response = await fetchImpl(base + path, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          'User-Agent': 'cardenveil-forge',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body !== undefined || raw ? { 'Content-Type': 'application/json' } : {}),
        },
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      });
      if (response.status === 404 && method === 'GET') return null;
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        console.error('GitHub', method, path, response.status, detail.slice(0, 300));
        throw new PublishError(`GitHub a refusé la demande (${response.status}).`, 502);
      }
      return response.json();
    },
  };
}

export async function handle(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const configured = Boolean(env.FORGE_PUBLISH_PASSWORD && env.GITHUB_TOKEN);
  const origin = request.headers.get('Origin');
  if (request.method !== 'GET' && origin && origin !== url.origin) return reply({}, 403);
  const password = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];

  if (request.method === 'GET' && !password) return reply({ configured });
  if (!configured) throw new PublishError('La publication n’est pas configurée sur ce site.', 503);
  if (!(await samePassword(password, env.FORGE_PUBLISH_PASSWORD))) throw new PublishError('Mot de passe de publication incorrect.', 401);
  if (request.method === 'GET') return reply({ configured, ok: true });
  if (request.method !== 'POST') return reply({}, 405);

  const api = github(env, fetchImpl);

  if (url.searchParams.get('step') === 'blob') {
    // Le corps est déjà au format de l'API GitHub : il est transmis sans être relu.
    const length = Number(request.headers.get('Content-Length') || 0);
    if (length > MAX_ARCHIVE) throw new PublishError('Archive trop volumineuse.', 413);
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_ARCHIVE) throw new PublishError('Archive trop volumineuse.', 413);
    const head = new TextDecoder().decode(body.slice(0, 40));
    if (!head.startsWith('{"encoding":"base64","content":"')) throw new PublishError('Archive invalide.');
    const blob = await api.call('/git/blobs', { method: 'POST', raw: body });
    return reply({ sha: blob.sha });
  }

  let payload;
  try { payload = await request.json(); } catch { throw new PublishError('JSON invalide.'); }
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (!items.length) throw new PublishError('Aucune fiche à publier.');
  if (items.length > MAX_ITEMS) throw new PublishError(`${MAX_ITEMS} fiches au plus par publication.`);
  const seen = new Set();
  for (const item of items) {
    if (!ID_PATTERN.test(item?.id ?? '')) throw new PublishError(`Identifiant invalide : ${String(item?.id).slice(0, 80)}`);
    if (seen.has(item.id)) throw new PublishError(`Identifiant en double : ${item.id}`);
    seen.add(item.id);
    if (item.mode !== 'add' && item.mode !== 'overwrite') throw new PublishError('Mode de publication invalide.');
    if (item.npc != null) {
      item.creature = cleanCreature(item);
      if (item.metadata != null) item.metadata = cleanMetadata(item.metadata, []);
      if (item.pictos != null) item.pictos = cleanPictos(item.pictos);
      continue;
    }
    if (!SHA_PATTERN.test(item.blob ?? '')) throw new PublishError('Archive non envoyée.');
    if (item.pictos != null) item.pictos = cleanPictos(item.pictos);
  }

  const ref = await api.call(`/git/ref/heads/${api.branch}`);
  if (!ref) throw new PublishError('Branche introuvable.', 502);
  const parent = await api.call(`/git/commits/${ref.object.sha}`);
  for (const item of items) {
    // Une créature peut remplacer un PNJ d'origine du bestiaire, absent de CREATURE_DIR : seul l'ajout est contrôlé.
    if (item.creature && item.mode === 'overwrite') continue;
    const existing = await api.call(`/contents/${item.creature ? `${CREATURE_DIR}/${item.id}.json` : `Final/${item.id}.zip`}?ref=${ref.object.sha}`);
    if (item.mode === 'add' && existing) throw new PublishError(`« ${item.id} » existe déjà sur le site : choisissez « écraser » ou un autre identifiant.`, 409);
    if (item.mode === 'overwrite' && !existing) throw new PublishError(`« ${item.id} » n’existe pas sur le site.`, 409);
  }
  const entries = items.flatMap(item => (item.creature ? [
    { path: `${CREATURE_DIR}/${item.id}.json`, mode: '100644', type: 'blob', content: item.creature.text },
    ...(item.portrait ? [{ path: `web/public${item.creature.portrait}`, mode: '100644', type: 'blob', sha: item.portrait.blob }] : []),
  ] : [{ path: `Final/${item.id}.zip`, mode: '100644', type: 'blob', sha: item.blob }]));
  // Résumés du catalogue et pictogrammes préparés dans la Forge : mêmes fichiers que les scripts locaux.
  const readJson = async path => {
    const file = await api.call(`/contents/${path}?ref=${ref.object.sha}`);
    if (!file?.content) throw new PublishError(`${path} introuvable.`, 502);
    return JSON.parse(decodeBase64Text(file.content));
  };
  if (items.some(item => !item.creature && item.metadata != null)) {
    const document = await readJson(METADATA_FILE);
    for (const item of items) if (!item.creature && item.metadata != null) document.characters[item.id] = cleanMetadata(item.metadata, document.classVocabulary ?? []);
    entries.push({ path: METADATA_FILE, mode: '100644', type: 'blob', content: JSON.stringify(document, null, 2) + '\n' });
  }
  if (items.some(item => !item.creature && item.pictos != null)) {
    const document = await readJson(PICTOS_FILE);
    document.characters ??= {};
    for (const item of items) if (!item.creature && item.pictos != null) document.characters[item.id] = item.pictos;
    entries.push({ path: PICTOS_FILE, mode: '100644', type: 'blob', content: JSON.stringify(document, null, 1) + '\n' });
  }
  // Seuls les résultats envoyés remplacent ceux du site : republier une fiche garde son résumé et ses pictogrammes.
  if (items.some(item => item.creature && (item.metadata != null || item.pictos != null))) {
    const document = await readJson(PREPARATION_FILE);
    for (const item of items) if (item.creature && (item.metadata != null || item.pictos != null)) {
      document[item.id] = { ...document[item.id], ...(item.metadata != null ? { metadata: item.metadata } : {}), ...(item.pictos != null ? { pictos: item.pictos } : {}) };
    }
    entries.push({ path: PREPARATION_FILE, mode: '100644', type: 'blob', content: JSON.stringify(document, null, 1) + '\n' });
  }
  const tree = await api.call('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree: entries } });
  const names = items.map(item => String(item.name || item.id).replace(/[\r\n]+/g, ' ').slice(0, 80));
  const added = items.filter(item => item.mode === 'add').length;
  const message = [
    `feat(${items.every(item => item.creature) ? 'bestiaire' : 'personnages'}): publication depuis la Forge (${items.length - added} mis à jour, ${added} ajouté${added > 1 ? 's' : ''})`,
    '',
    ...items.map((item, index) => `- ${item.mode === 'add' ? 'Ajout' : 'Mise à jour'} : ${names[index]} (${item.id})`),
  ].join('\n');
  const commit = await api.call('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [parent.sha] } });
  await api.call(`/git/refs/heads/${api.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  return reply({ commit: commit.sha, url: `https://github.com/${api.repo}/commit/${commit.sha}`, published: items.map(item => item.id) });
}
