// Serveur MCP de la Forge (transport « Streamable HTTP », réponses JSON) pour un connecteur ChatGPT.
// L'URL du connecteur contient la clé Forge de l'utilisateur : /api/mcp/<clé>.
// ChatGPT peut lire les règles, les PJ et les PNJ publiés, vérifier une fiche avec les règles de la
// Forge, et déposer une fiche dans la boîte d'envoi : la Forge la récupère par un lien.
import { KIND, REFERENCE_TOPICS, prepare, reference } from './forge-core.js';
import { ID_PATTERN, InboxError } from './inbox.js';

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'cardenveil-forge', title: 'Forge Cardenveil', version: '1.0.0' };
const SITE_KEYS = ['catalog', 'download', 'printUrl', 'pageUrl'];

const INSTRUCTIONS = `Forge Cardenveil : création de personnages (format rpsheet) et de PNJ (format cardenveil-npc) pour le JDR Cardenveil.
Démarche : 1) lire les règles avec reference_cardenveil (« personnage » ou « creature », puis races, capacites…) et, si utile, s'inspirer des fiches publiées (chercher_personnages, chercher_creatures) ; 2) écrire la fiche JSON en partant de la fiche vierge ; 3) la passer à verifier_fiche et corriger les erreurs ; 4) l'envoyer avec envoyer_vers_forge et donner à l'utilisateur le lien renvoyé, qui ouvre la fiche dans sa Forge.
Ne calculez pas les valeurs dérivées : la Forge les recalcule (tout arrondi à l'inférieur).
PNJ : renseignez le profil abstrait (reference_cardenveil « equilibrage ») et la nature de chaque capacité (degats, soft-cc, hard-cc, protection, soin, utilitaire). La Forge en déduit les PV et écrit la valeur des dégâts dans capacities[].damage[0].value ; elle déduit la nature du texte si vous ne la donnez pas. Laissez les champs image vides : les illustrations et pictogrammes ne sont pas choisis ici.
Les fiches que l'utilisateur envoie depuis sa Forge se lisent avec fiches_de_la_forge puis lire_fiche_de_la_forge.`;

const kindLabel = kind => (kind === KIND.CREATURE ? 'PNJ' : 'personnage');
const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

export const TOOLS = [
  {
    name: 'reference_cardenveil', title: 'Règles de création',
    description: 'Règles et listes de référence de la Forge. Sujets : personnage (règles, caractéristiques, couleurs, archétypes, fiche vierge), races, competences, capacites (genres de capacités de personnage, avec exemples publiés), creature (tiers, codes de capacité, fiche vierge cardenveil-npc), capacites-creature, equilibrage (profil abstrait, budgets, natures des capacités, calcul des PV et des dégâts).',
    inputSchema: { type: 'object', properties: { sujet: { type: 'string', enum: REFERENCE_TOPICS } }, required: ['sujet'], additionalProperties: false },
    annotations: read,
  },
  {
    name: 'chercher_personnages', title: 'Chercher des personnages publiés',
    description: 'Liste les personnages joueurs publiés sur le site (id, nom, race, niveau, totem, classes). Filtre facultatif par nom.',
    inputSchema: { type: 'object', properties: { recherche: { type: 'string' } }, additionalProperties: false },
    annotations: read,
  },
  {
    name: 'lire_personnage', title: 'Lire un personnage publié',
    description: 'Fiche rpsheet complète d\'un personnage publié, par son id.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: read,
  },
  {
    name: 'chercher_creatures', title: 'Chercher des PNJ du bestiaire',
    description: 'Liste les PNJ du bestiaire (id, nom, tier, niveau, type). Filtres facultatifs : nom, tier (1 à 6), niveau minimal et maximal. 40 résultats au plus.',
    inputSchema: { type: 'object', properties: { recherche: { type: 'string' }, tier: { type: 'integer', minimum: 1, maximum: 6 }, niveau_min: { type: 'integer' }, niveau_max: { type: 'integer' } }, additionalProperties: false },
    annotations: read,
  },
  {
    name: 'lire_creature', title: 'Lire un PNJ du bestiaire',
    description: 'Fiche cardenveil-npc complète d\'un PNJ du bestiaire, par son id.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: read,
  },
  {
    name: 'verifier_fiche', title: 'Vérifier une fiche',
    description: 'Vérifie une fiche (personnage rpsheet ou PNJ cardenveil-npc) avec les règles de la Forge, sans l\'enregistrer : erreurs de structure, valeurs que la Forge calculerait, écarts aux règles, liste de contrôle et, pour un PNJ, l\'équilibrage de chaque capacité sur le profil abstrait (nature retenue, budget en d6, valeur écrite).',
    inputSchema: { type: 'object', properties: { fiche: { type: 'object', description: 'La fiche JSON complète.' }, equilibrer: { type: 'boolean', description: 'PNJ : équilibrer sur le profil abstrait (PV max, valeur des dégâts dans damage[].value, DC). Par défaut : oui.' } }, required: ['fiche'] },
    annotations: read,
  },
  {
    name: 'envoyer_vers_forge', title: 'Envoyer dans la Forge',
    description: 'Vérifie la fiche, applique les calculs de la Forge (pour un PNJ : équilibrage sur le profil abstrait, valeur des dégâts écrite dans damage[].value) et la dépose dans la boîte d\'envoi de l\'utilisateur. Renvoie un lien qui ouvre la fiche en brouillon dans sa Forge (valable 7 jours). Donnez ce lien à l\'utilisateur.',
    inputSchema: { type: 'object', properties: { fiche: { type: 'object', description: 'La fiche JSON complète.' }, equilibrer: { type: 'boolean', description: 'PNJ : équilibrer sur le profil abstrait (PV max, valeur des dégâts dans damage[].value, DC). Par défaut : oui.' } }, required: ['fiche'] },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'fiches_de_la_forge', title: 'Fiches envoyées par la Forge',
    description: 'Liste les fiches que l\'utilisateur a envoyées depuis sa Forge vers ChatGPT (bouton « Envoyer à ChatGPT »).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: read,
  },
  {
    name: 'lire_fiche_de_la_forge', title: 'Lire une fiche envoyée par la Forge',
    description: 'Contenu complet d\'une fiche envoyée depuis la Forge, par son id (voir fiches_de_la_forge).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: read,
  },
];

class ToolError extends Error {}

function result(value, summary) {
  return { content: [{ type: 'text', text: summary ? `${summary}\n\n${JSON.stringify(value)}` : JSON.stringify(value) }], structuredContent: Array.isArray(value) ? { resultats: value } : value };
}

function verdict(prepared) {
  if (!prepared.ok) return { valide: false, erreurs: prepared.errors };
  return {
    valide: true,
    type: kindLabel(prepared.kind),
    calculsAppliques: prepared.applied,
    ecartsAuxRegles: prepared.warnings,
    remarques: prepared.remarks,
    listeDeControle: prepared.checklist,
    ...(prepared.balance ? { equilibrage: prepared.balance } : {}),
    fiche: prepared.sheet,
  };
}

/**
 * @param deps.assets(path) → Promise<objet JSON | null> : données publiques du site.
 * @param deps.inbox interface de inbox.js ; deps.owner empreinte de la clé ; deps.origin origine du site.
 */
export async function callTool(name, args = {}, { assets, inbox, owner, origin }) {
  switch (name) {
    case 'reference_cardenveil': {
      const data = reference(args.sujet);
      if (data === null) throw new ToolError(`Sujet inconnu. Sujets : ${REFERENCE_TOPICS.join(', ')}.`);
      return result(data);
    }
    case 'chercher_personnages': {
      const list = (await assets('/data/characters.json')) ?? [];
      const query = plain(args.recherche).trim();
      return result(list.filter(item => !query || plain(item.identity?.nom).includes(query)).map(item => ({
        id: item.id, nom: item.identity?.nom, race: item.identity?.race, niveau: item.identity?.niveau, totem: item.totem?.nom ?? '',
        classes: item.catalog?.class ?? [], difficulte: item.catalog?.difficulty ?? null, resume: item.catalog?.gameplaySummary ?? '',
      })));
    }
    case 'lire_personnage': {
      const list = (await assets('/data/characters.json')) ?? [];
      const found = list.find(item => item.id === args.id);
      if (!found) throw new ToolError('Personnage introuvable : utilisez chercher_personnages pour obtenir son id.');
      const sheet = { ...found };
      SITE_KEYS.forEach(key => delete sheet[key]);
      return result(sheet);
    }
    case 'chercher_creatures': {
      const index = (await assets('/data/bestiaire/index.json')) ?? [];
      const query = plain(args.recherche).trim();
      const matches = index.filter(item => (!query || plain(item.nom).includes(query) || plain(item.nomSource).includes(query))
        && (args.tier == null || item.tier === args.tier)
        && (args.niveau_min == null || item.niveau >= args.niveau_min)
        && (args.niveau_max == null || item.niveau <= args.niveau_max));
      return result(matches.slice(0, 40).map(item => ({ id: item.id, nom: item.nom, tier: item.tier, rang: item.rangLabel, niveau: item.niveau, type: item.typeCreature, pvMax: item.pvMax })),
        `${matches.length} PNJ trouvé${matches.length > 1 ? 's' : ''}${matches.length > 40 ? ' (40 premiers affichés)' : ''}.`);
    }
    case 'lire_creature': {
      if (!/^[a-z0-9-]{1,80}$/.test(String(args.id ?? ''))) throw new ToolError('Identifiant invalide.');
      const sheet = await assets(`/data/bestiaire/${args.id}.json`);
      if (!sheet) throw new ToolError('PNJ introuvable : utilisez chercher_creatures pour obtenir son id.');
      return result(sheet);
    }
    case 'verifier_fiche':
      return result(verdict(prepare(args.fiche, null, { equilibrer: args.equilibrer !== false })));
    case 'envoyer_vers_forge': {
      const prepared = prepare(args.fiche, null, { equilibrer: args.equilibrer !== false });
      if (!prepared.ok) throw new ToolError(`Fiche refusée, rien n'a été envoyé.\n${prepared.errors.join('\n')}`);
      const name = prepared.sheet.identity?.nom?.trim() || `${kindLabel(prepared.kind)} sans nom`;
      const stored = await inbox.put({ owner, direction: 'to-forge', kind: prepared.kind, name, sheet: prepared.sheet });
      const lien = `${origin}/forge/#recevoir=${stored.id}`;
      return result({
        envoye: true, lien, nom: name, type: kindLabel(prepared.kind), expire: new Date(stored.expires).toISOString(),
        calculsAppliques: prepared.applied, ecartsAuxRegles: prepared.warnings, listeDeControle: prepared.checklist,
        ...(prepared.balance ? { equilibrage: prepared.balance } : {}),
      }, `${name} est dans la boîte d'envoi de la Forge. Lien à donner à l'utilisateur : ${lien} (il apparaît aussi dans la Forge, rubrique « Reçues de ChatGPT »).`);
    }
    case 'fiches_de_la_forge': {
      const rows = await inbox.list(owner, 'to-chatgpt');
      return result(rows.map(row => ({ id: row.id, nom: row.name, type: kindLabel(row.kind), envoyee: new Date(row.created).toISOString() })),
        rows.length ? undefined : 'Aucune fiche envoyée depuis la Forge. Dans la Forge, le bouton « Envoyer à ChatGPT » d\'une fiche la rend lisible ici.');
    }
    case 'lire_fiche_de_la_forge': {
      if (!ID_PATTERN.test(String(args.id ?? ''))) throw new ToolError('Identifiant invalide.');
      const row = await inbox.get(args.id);
      if (!row || row.owner !== owner || row.direction !== 'to-chatgpt') throw new ToolError('Fiche introuvable ou expirée : utilisez fiches_de_la_forge.');
      return result({ id: row.id, type: kindLabel(row.kind), fiche: row.sheet });
    }
    default:
      throw new ToolError(`Outil inconnu : ${name}.`);
  }
}

async function dispatch(message, deps) {
  const { id, method, params = {} } = message ?? {};
  const answer = value => ({ jsonrpc: '2.0', id, result: value });
  const fail = (code, text) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message: text } });
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string') return fail(-32600, 'Requête JSON-RPC invalide.');
  const notification = id === undefined || id === null;
  if (notification) return null;
  switch (method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      return answer({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return answer({});
    case 'tools/list':
      return answer({ tools: TOOLS });
    case 'tools/call': {
      if (!TOOLS.some(tool => tool.name === params.name)) return fail(-32602, `Outil inconnu : ${params.name}.`);
      try {
        return answer(await callTool(params.name, params.arguments ?? {}, deps));
      } catch (error) {
        if (error instanceof ToolError || error instanceof InboxError) return answer({ content: [{ type: 'text', text: error.message }], isError: true });
        throw error;
      }
    }
    case 'resources/list':
      return answer({ resources: [] });
    case 'prompts/list':
      return answer({ prompts: [] });
    default:
      return fail(-32601, `Méthode non prise en charge : ${method}.`);
  }
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version', 'Access-Control-Expose-Headers': 'Mcp-Session-Id' };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });

/** Traite une requête HTTP MCP. */
export async function handleMcp(request, deps) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS', ...CORS } });
  let body;
  try { body = await request.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalide.' } }, 400); }
  const messages = Array.isArray(body) ? body : [body];
  const replies = [];
  for (const message of messages) {
    const reply = await dispatch(message, deps);
    if (reply) replies.push(reply);
  }
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return json(Array.isArray(body) ? replies : replies[0]);
}
