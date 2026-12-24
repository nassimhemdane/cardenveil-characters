// Pictogrammes : recherche, coloration et insertion dans la fiche.
// L'index embarqué couvre les icônes déjà utilisées sur le site ; la bibliothèque complète (médiéval-fantasy,
// annotée, /pictos/library.json) est chargée à l'ouverture du sélecteur.
// Un pictogramme choisi est enregistré dans `image` comme SVG en data URL, coloré : la fiche reste
// autonome (site, Atelier, impression) et le choix peut être retrouvé pour être modifié.
import index from './pictos.generated.json' with { type: 'json' };
import { plain } from '../rules/numbers.js';

export const PICTOS = index.icons;
export const PICTO_LICENSE = index.license;
export const LIBRARY_URL = '/pictos/library.json';

let library = null;

/** Bibliothèque complète, icônes déjà utilisées en tête. Une seule requête par page. */
export function loadPictoLibrary(fetchImpl = fetch) {
  library ??= fetchImpl(LIBRARY_URL)
    .then(response => {
      if (!response.ok) throw new Error(`Bibliothèque de pictogrammes indisponible (${response.status}).`);
      return response.json();
    })
    .then(data => mergeLibrary(data.icons))
    .catch(error => { library = null; throw error; });
  return library;
}

export function mergeLibrary(entries) {
  const annotated = new Map(entries.map(entry => [entry.id, entry]));
  const known = new Set(PICTOS.map(picto => picto.id));
  const complete = entry => ({ ...pictoFromId(entry.id), ...entry });
  return [
    ...PICTOS.filter(picto => annotated.has(picto.id)).map(picto => {
      const entry = annotated.get(picto.id);
      return { ...picto, keywords: [...new Set([...picto.keywords, ...entry.keywords])] };
    }),
    ...entries.filter(entry => !known.has(entry.id)).map(complete),
  ];
}

/** Pictogramme de la banque à partir de son seul identifiant `auteur--nom`. */
function pictoFromId(id) {
  const [author, name] = id.split('--');
  const label = name.replace(/-/g, ' ');
  return { id, file: `/pictos/bank/${id}.svg`, label, author, keywords: [], usedFor: [], credit: `${label} — ${author}, game-icons.net (CC BY 3.0)` };
}

export const PICTO_COLORS = [
  { id: 'red', label: 'Rouge (♥ ♦)', value: '#9e2535' },
  { id: 'black', label: 'Noir (♣ ♠)', value: '#263a40' },
  { id: 'ink', label: 'Encre', value: '#30382f' },
  { id: 'force', label: 'Force', value: '#b42332' },
  { id: 'agilite', label: 'Agilité', value: '#187647' },
  { id: 'esprit', label: 'Esprit', value: '#245bc1' },
  { id: 'social', label: 'Social', value: '#7541a7' },
];

/** Couleur par défaut d'un pictogramme selon l'enseigne de la capacité. */
export const suitColor = color => (color === 'heart' || color === 'diamond' ? '#9e2535' : '#263a40');

export const findPicto = id => PICTOS.find(picto => picto.id === id || picto.file === id)
  ?? (/^[a-z0-9-]+--[a-z0-9-]+$/.test(id ?? '') ? pictoFromId(id) : null);

const searchTexts = new WeakMap();
function searchText(picto) {
  if (!searchTexts.has(picto)) {
    const label = plain(picto.label);
    const all = plain([picto.label, ...picto.keywords, ...picto.usedFor].join(' '));
    searchTexts.set(picto, { label, all, words: new Set(all.split(/[^a-z0-9]+/)) });
  }
  return searchTexts.get(picto);
}

/** Recherche par mots-clés (français ou anglais) ; un mot entier passe avant un fragment. Sans requête, début de liste. */
export function searchPictos(query, limit = 80, list = PICTOS) {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return list.slice(0, limit);
  const scored = [];
  for (const picto of list) {
    const text = searchText(picto);
    let score = 0;
    for (const term of terms) {
      if (text.label.includes(term)) score += 3;
      else if (text.all.includes(term)) score += 1;
      else { score = 0; break; }
      if (text.words.has(term)) score += 4;
    }
    if (score) scored.push([score, picto]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, picto]) => picto);
}

const cache = new Map();

async function svgText(file) {
  if (!cache.has(file)) {
    cache.set(file, fetch(file).then(response => {
      if (!response.ok) throw new Error(`Pictogramme introuvable : ${file}`);
      return response.text();
    }));
  }
  return cache.get(file);
}

/** SVG coloré, en data URL, avec le pictogramme et la couleur mémorisés pour l'édition. */
export async function pictoDataUrl(picto, color) {
  const source = typeof picto === 'string' ? findPicto(picto) : picto;
  if (!source) throw new Error('Pictogramme inconnu.');
  const svg = (await svgText(source.file))
    .replace(/fill="#000"/g, `fill="${color}"`)
    .replace('<svg ', `<svg data-forge-picto="${source.id}" data-forge-color="${color}" `);
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

/** Pictogramme et couleur d'une image de la fiche, si c'est un pictogramme de la Forge. */
export function pictoFromImage(image) {
  if (!String(image ?? '').startsWith('data:image/svg+xml;base64,')) return null;
  try {
    const svg = decodeURIComponent(escape(atob(image.slice('data:image/svg+xml;base64,'.length, image.length).slice(0, 4000))));
    const id = /data-forge-picto="([^"]+)"/.exec(svg)?.[1];
    const color = /data-forge-color="([^"]+)"/.exec(svg)?.[1];
    return id ? { picto: findPicto(id), color: color ?? '#263a40' } : null;
  } catch {
    return null;
  }
}
