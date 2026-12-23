// Archiveur d'images : réduit les images trop grandes (côté le plus long ≤ 1400 px pour le portrait,
// ≤ 512 px pour les autres) et les enregistre en PNG couleurs vraies, sans perte : aucune palette ni
// tramage, la compression ne doit pas se voir. (Les fonctions de palette restent pour les tests et l'outillage.)
import { zlibSync } from 'fflate';

export const PORTRAIT_MAX = 1400;
export const OTHER_MAX = 512;
export const PALETTE_COLORS = 128;

/** Dimensions après réduction (comme PIL thumbnail : jamais d'agrandissement, proportions gardées). */
export function thumbnailSize(width, height, max) {
  if (width <= max && height <= max) return { width, height };
  const scale = Math.min(max / width, max / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Palette par coupe médiane sur les pixels RGB (tableau [r,g,b,…]). */
export function medianCut(rgb, colors = PALETTE_COLORS) {
  const count = rgb.length / 3;
  const indices = new Uint32Array(count);
  for (let index = 0; index < count; index += 1) indices[index] = index;
  const boxes = [{ start: 0, end: count }];
  const range = box => {
    const min = [255, 255, 255], max = [0, 0, 0];
    for (let position = box.start; position < box.end; position += 1) {
      const base = indices[position] * 3;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = rgb[base + channel];
        if (value < min[channel]) min[channel] = value;
        if (value > max[channel]) max[channel] = value;
      }
    }
    const spans = max.map((value, channel) => value - min[channel]);
    const channel = spans.indexOf(Math.max(...spans));
    return { channel, span: spans[channel] };
  };
  while (boxes.length < colors) {
    let best = -1, bestScore = 0, bestRange = null;
    for (let index = 0; index < boxes.length; index += 1) {
      const box = boxes[index];
      if (box.end - box.start < 2) continue;
      const boxRange = range(box);
      const score = boxRange.span * (box.end - box.start);
      if (score > bestScore) { best = index; bestScore = score; bestRange = boxRange; }
    }
    if (best === -1) break;
    const box = boxes[best];
    const slice = Array.from(indices.subarray(box.start, box.end)).sort((a, b) => rgb[a * 3 + bestRange.channel] - rgb[b * 3 + bestRange.channel]);
    indices.set(slice, box.start);
    const middle = box.start + (slice.length >> 1);
    boxes.splice(best, 1, { start: box.start, end: middle }, { start: middle, end: box.end });
  }
  return boxes.map(box => {
    const sum = [0, 0, 0];
    for (let position = box.start; position < box.end; position += 1) {
      const base = indices[position] * 3;
      sum[0] += rgb[base]; sum[1] += rgb[base + 1]; sum[2] += rgb[base + 2];
    }
    const size = Math.max(1, box.end - box.start);
    return sum.map(value => Math.round(value / size));
  });
}

/** Indices de palette avec tramage Floyd–Steinberg. */
export function ditherToPalette(rgb, width, height, palette) {
  const work = Float32Array.from(rgb);
  const output = new Uint8Array(width * height);
  const cache = new Map();
  const nearest = (r, g, b) => {
    const key = (r << 16) | (g << 8) | b;
    const known = cache.get(key);
    if (known !== undefined) return known;
    let best = 0, distance = Infinity;
    for (let index = 0; index < palette.length; index += 1) {
      const [pr, pg, pb] = palette[index];
      const current = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
      if (current < distance) { distance = current; best = index; }
    }
    cache.set(key, best);
    return best;
  };
  const spread = (x, y, error, factor) => {
    if (x < 0 || x >= width || y >= height) return;
    const base = (y * width + x) * 3;
    for (let channel = 0; channel < 3; channel += 1) work[base + channel] += error[channel] * factor;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const base = (y * width + x) * 3;
      const r = Math.min(255, Math.max(0, Math.round(work[base])));
      const g = Math.min(255, Math.max(0, Math.round(work[base + 1])));
      const b = Math.min(255, Math.max(0, Math.round(work[base + 2])));
      const index = nearest(r, g, b);
      output[y * width + x] = index;
      const [pr, pg, pb] = palette[index];
      const error = [r - pr, g - pg, b - pb];
      spread(x + 1, y, error, 7 / 16);
      spread(x - 1, y + 1, error, 3 / 16);
      spread(x, y + 1, error, 5 / 16);
      spread(x + 1, y + 1, error, 1 / 16);
    }
  }
  return output;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let index = 0; index < 4; index += 1) out[4 + index] = type.charCodeAt(index);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** PNG indexé (type de couleur 3, 8 bits). */
export function encodeIndexedPng(indices, width, height, palette) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width); view.setUint32(4, height);
  header.set([8, 3, 0, 0, 0], 8);
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y += 1) raw.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('PLTE', Uint8Array.from(palette.flat())),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ];
  const png = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) { png.set(part, offset); offset += part.length; }
  return png;
}

/** PNG couleurs vraies RGBA (type 6, 8 bits), filtre choisi ligne par ligne (heuristique de la somme minimale). */
export function encodeRgbaPng(rgba, width, height) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width); view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  const candidate = new Uint8Array(stride);
  const best = new Uint8Array(stride);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < height; y += 1) {
    const row = y * stride;
    let bestType = 0, bestScore = Infinity;
    for (let type = 0; type < 5; type += 1) {
      let score = 0;
      for (let x = 0; x < stride; x += 1) {
        const value = rgba[row + x];
        const left = x >= 4 ? rgba[row + x - 4] : 0;
        const up = y ? rgba[row - stride + x] : 0;
        const upLeft = y && x >= 4 ? rgba[row - stride + x - 4] : 0;
        const predicted = type === 0 ? 0 : type === 1 ? left : type === 2 ? up : type === 3 ? (left + up) >> 1 : paeth(left, up, upLeft);
        const filtered = (value - predicted) & 0xff;
        candidate[x] = filtered;
        score += filtered < 128 ? filtered : 256 - filtered;
      }
      if (score < bestScore) { bestScore = score; bestType = type; best.set(candidate); }
    }
    raw[y * (stride + 1)] = bestType;
    raw.set(best, y * (stride + 1) + 1);
  }
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ];
  const png = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) { png.set(part, offset); offset += part.length; }
  return png;
}

/** Pixels RGBA → PNG archivé, sans perte. */
export function archivePixels(rgba, width, height) {
  return encodeRgbaPng(rgba, width, height);
}

/** Ancien format : RGB, palette de 128 couleurs, tramage (n'est plus utilisé par l'archiveur). */
export function palettePixels(rgba, width, height) {
  const rgb = new Uint8Array(width * height * 3);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    rgb[pixel * 3] = rgba[pixel * 4]; rgb[pixel * 3 + 1] = rgba[pixel * 4 + 1]; rgb[pixel * 3 + 2] = rgba[pixel * 4 + 2];
  }
  const palette = medianCut(rgb, PALETTE_COLORS);
  return encodeIndexedPng(ditherToPalette(rgb, width, height, palette), width, height, palette);
}

const toDataUrl = bytes => {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return `data:image/png;base64,${btoa(binary)}`;
};

/** Image (URL ou data URL) → PNG archivé en data URL ; les SVG (pictogrammes) restent tels quels. */
export async function archiveImage(source, max) {
  if (typeof source !== 'string' || !source || source.startsWith('data:image/svg')) return source;
  const blob = await (await fetch(source)).blob();
  if (blob.type === 'image/svg+xml') return source;
  const bitmap = await createImageBitmap(blob);
  const { width, height } = thumbnailSize(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return toDataUrl(archivePixels(context.getImageData(0, 0, width, height).data, width, height));
}

/** Toutes les images d'une fiche : portrait, totem, capacités. Retourne les changements { path: 'a.b.c', value }. */
export async function archiveSheetImages(sheet, archive = archiveImage) {
  const changes = [];
  const run = async (path, value, max) => {
    if (!value) return;
    const next = await archive(value, max);
    if (next !== value) changes.push({ path, value: next });
  };
  await run('portrait', sheet.portrait, PORTRAIT_MAX);
  await run('totem.image', sheet.totem?.image, OTHER_MAX);
  for (const [index, capacity] of (sheet.capacities ?? []).entries()) await run(`capacities.${index}.image`, capacity?.image, OTHER_MAX);
  return changes;
}
