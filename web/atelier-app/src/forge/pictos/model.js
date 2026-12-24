// Étape 2 des pictogrammes : annotation ontologique → pictogramme, sans modèle de langage.
// Portage exact de picto_model (D:\Cardenveil\picto_model\picto_model.py) : la table concept × icône est
// calculée une fois par ce modèle (export_site_table.py, CLIP ViT-L/14) et publiée dans /pictos/model/.
// Ici on ne fait que combiner ses lignes (poids des rôles, filtre fantasy) puis l'affectation hongroise.
// Ce module ne voit jamais le texte des capacités : uniquement l'annotation (contrat cardenveil-picto/1.0).

export const MODEL_BASE = '/pictos/model/';
let loading = null;

async function fetchModel(fetchImpl, base, cache) {
  const get = async (file, name) => {
    const response = await fetchImpl(base + file, { cache });
    if (!response.ok) throw new Error(`${name} indisponible (${response.status})`);
    return response;
  };
  const index = await (await get('index.json', 'modèle')).json();
  // L'empreinte dans l'adresse empêche d'associer cet index à la table d'une autre version gardée en cache.
  const table = await (await get(`table.bin${index.tableHash ? `?v=${index.tableHash}` : ''}`, 'table')).arrayBuffer();
  return table.byteLength === index.concepts.length * index.icons.length * 2 ? createModel(index, new Int16Array(table)) : null;
}

/** Charge l'index et la table (≈ 6 Mo, une seule fois par page) ; relit tout sans cache si les versions diffèrent. */
export function loadModel(fetchImpl = fetch, base = MODEL_BASE) {
  loading ??= (async () => {
    const model = await fetchModel(fetchImpl, base, 'no-cache') ?? await fetchModel(fetchImpl, base, 'reload');
    if (!model) throw new Error('le site est en cours de mise à jour. Réessayez dans une minute.');
    return model;
  })().catch(error => { loading = null; throw error; });
  return loading;
}

export function createModel(index, table) {
  const icons = index.icons.length;
  if (table.length !== index.concepts.length * icons) throw new Error('Table du modèle incohérente.');
  const rowOf = new Map(index.concepts.map((id, row) => [id, row]));
  return { index, table, icons, rowOf };
}

/** Score de chaque icône pour une capacité (null sans concept utilisable), comme PictoModel.ability_scores. */
export function abilityScores(model, item) {
  const { index, table, icons, rowOf } = model;
  const total = new Float64Array(icons);
  let weights = 0;
  for (const theme of item.themes ?? []) {
    if (theme.concept.startsWith('marker.')) continue;
    const row = rowOf.get(theme.concept);
    const weight = index.roleWeights[theme.role];
    if (row === undefined || !weight) continue;
    const offset = row * icons;
    for (let icon = 0; icon < icons; icon += 1) total[icon] += weight * table[offset + icon];
    weights += weight;
  }
  if (!weights) return null;
  for (let icon = 0; icon < icons; icon += 1) total[icon] = total[icon] / index.scale / weights - index.penalty[icon];
  return total;
}

const topIndices = (scores, count) => Array.from(scores.keys()).sort((a, b) => scores[b] - scores[a] || a - b).slice(0, count);

/**
 * Affectation minimisant le coût total (algorithme hongrois, lignes ≤ colonnes).
 * @returns pour chaque ligne, l'indice de colonne choisi.
 */
export function hungarian(cost) {
  const rows = cost.length;
  const columns = cost[0]?.length ?? 0;
  if (rows > columns) throw new Error('Plus de capacités que de pictogrammes candidats.');
  const u = new Float64Array(rows + 1), v = new Float64Array(columns + 1);
  const owner = new Int32Array(columns + 1), way = new Int32Array(columns + 1);
  for (let row = 1; row <= rows; row += 1) {
    owner[0] = row;
    let column0 = 0;
    const min = new Float64Array(columns + 1).fill(Infinity);
    const used = new Uint8Array(columns + 1);
    do {
      used[column0] = 1;
      const row0 = owner[column0];
      let delta = Infinity, column1 = 0;
      for (let column = 1; column <= columns; column += 1) {
        if (used[column]) continue;
        const current = cost[row0 - 1][column - 1] - u[row0] - v[column];
        if (current < min[column]) { min[column] = current; way[column] = column0; }
        if (min[column] < delta) { delta = min[column]; column1 = column; }
      }
      for (let column = 0; column <= columns; column += 1) {
        if (used[column]) { u[owner[column]] += delta; v[column] -= delta; } else min[column] -= delta;
      }
      column0 = column1;
    } while (owner[column0] !== 0);
    do { const column1 = way[column0]; owner[column0] = owner[column1]; column0 = column1; } while (column0);
  }
  const result = new Array(rows).fill(-1);
  for (let column = 1; column <= columns; column += 1) if (owner[column]) result[owner[column] - 1] = column - 1;
  return result;
}

/**
 * Pictogramme de chaque capacité d'un personnage, sans doublon (PictoModel.map_character).
 * @returns { model, items: [{ ability_id, icon, score, top5, badge_concepts, badge, color_key }] }
 */
export function mapCharacter(model, annotation) {
  const { index } = model;
  const scored = annotation.items.map(item => ({ item, scores: abilityScores(model, item) }));
  const usable = scored.filter(entry => entry.scores);
  const candidates = [...new Set(usable.flatMap(entry => topIndices(entry.scores, index.topk ?? 40)))].sort((a, b) => a - b);
  const assignment = usable.length ? hungarian(usable.map(entry => candidates.map(icon => -entry.scores[icon]))) : [];
  const chosen = new Map(usable.map((entry, position) => [entry, candidates[assignment[position]]]));
  return {
    model: index.model,
    items: scored.map(entry => {
      const badgeConcepts = (entry.item.themes ?? []).map(theme => theme.concept).filter(concept => concept.startsWith('marker.'));
      const badge = badgeConcepts.map(concept => index.badgeConvention?.[concept]).find(Boolean) ?? null;
      const base = { ability_id: entry.item.ability_id, badge_concepts: badgeConcepts, badge, color_key: entry.item.card_suit ?? null };
      if (!entry.scores) return { ...base, icon: null, score: null, top5: [] };
      const icon = chosen.get(entry);
      return {
        ...base,
        icon: index.icons[icon],
        credit: index.credits?.[index.icons[icon]] ?? null,
        score: Math.round(entry.scores[icon] * 1000) / 1000,
        top5: topIndices(entry.scores, 5).map(position => index.icons[position]),
      };
    }),
  };
}

/** Entrée de /pictos/mapping.json pour un pictogramme choisi par le modèle. */
export function mappingEntry(name, result) {
  if (!result?.icon) return null;
  const [author, icon] = result.icon.split('/');
  return {
    name,
    icon: `/pictos/bank/${author}--${icon}.svg`,
    badge: result.badge ? `/pictos/badges/${result.badge}.svg` : null,
    credit: result.credit ?? `${icon.replace(/-/g, ' ')} — ${author}, game-icons.net (CC BY 3.0)`,
  };
}
