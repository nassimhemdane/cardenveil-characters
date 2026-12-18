// Pictogrammes (game-icons.net, CC BY 3.0) : recherche, coloration et insertion dans la fiche.
// Un pictogramme choisi est enregistré dans `image` comme SVG en data URL, coloré : la fiche reste
// autonome (site, Atelier, impression) et le choix peut être retrouvé pour être modifié.
import index from './pictos.generated.json' with { type: 'json' };
import { plain } from '../rules/numbers.js';

export const PICTOS = index.icons;
export const PICTO_LICENSE = index.license;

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

export const findPicto = id => PICTOS.find(picto => picto.id === id || picto.file === id) ?? null;

/** Recherche par mots-clés (français ou anglais) ; sans requête, toute la liste. */
export function searchPictos(query, limit = 80) {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return PICTOS.slice(0, limit);
  const scored = [];
  for (const picto of PICTOS) {
    const haystack = plain([picto.label, ...picto.keywords, ...picto.usedFor].join(' '));
    let score = 0;
    for (const term of terms) {
      if (plain(picto.label).includes(term)) score += 3;
      else if (haystack.includes(term)) score += 1;
      else { score = 0; break; }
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
