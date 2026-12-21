/* Pictogrammes exportés comme images.
   Quand l'affichage « Pictogrammes » est choisi (même réglage que la fiche du catalogue), chaque
   pictogramme est dessiné en PNG, avec son cadre de couleur et son badge :
   - « Télécharger une copie » produit une archive dont les images de capacités et du totem sont
     ces pictogrammes ;
   - la fiche A4 (impression et PDF) les affiche à la place des illustrations.
   Sans pictogramme pour un personnage, rien ne change. */
(() => {
  'use strict';
  const KEY = 'cardenveil-ability-visual';
  const SUIT = { spade: '#27408b', heart: '#b3263a', diamond: '#c46a0a', club: '#1f7a4a' };
  const TOTEM = '#a8801f';
  const SITE_KEYS = ['catalog', 'download', 'printUrl', 'pageUrl'];
  const english = () => (document.documentElement.lang || '').startsWith('en');

  function enabled() {
    const asked = new URLSearchParams(location.search).get('visual');
    try {
      if (asked === 'pictos' || asked === 'images') localStorage.setItem(KEY, asked);
      return localStorage.getItem(KEY) === 'pictos';
    } catch { return asked === 'pictos'; }
  }

  let mappingPromise;
  const mapping = () => (mappingPromise ??= fetch('/pictos/mapping.json').then(r => (r.ok ? r.json() : null)).catch(() => null));

  /* --- Dessin ------------------------------------------------------------------------ */
  async function svgImage(url) {
    let text = await (await fetch(url)).text();
    // Taille explicite : certains navigateurs ne dessinent pas un SVG sans largeur ni hauteur.
    text = text.replace(/<svg\b([^>]*)>/, (all, attrs) => (/\bwidth=/.test(attrs) ? all : `<svg width="512" height="512"${attrs}>`));
    const src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    } finally { URL.revokeObjectURL(src); }
  }

  /** Glyphe recoloré : la forme du SVG, remplie de la couleur. */
  function tinted(image, size, color) {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, size, size);
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, size, size);
    return canvas;
  }

  const mix = (color, share, base = '#f7f3ea') => {
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const [a, b] = [rgb(color), rgb(base)];
    return `rgb(${a.map((value, i) => Math.round(value * share + b[i] * (1 - share))).join(',')})`;
  };

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** Pictogramme complet (cadre, glyphe, badge), en PNG. Mêmes proportions que l'affichage du site. */
  async function renderPicto(entry, color, size = 512) {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const context = canvas.getContext('2d');
    const margin = Math.round(size * 0.075);           // place pour le badge qui déborde du cadre
    const frame = size - 2 * margin;
    const border = Math.max(2, frame * 2 / 120);
    roundRect(context, margin + border / 2, margin + border / 2, frame - border, frame - border, frame * 9 / 120);
    context.fillStyle = mix(color, 0.16);
    context.fill();
    context.lineWidth = border;
    context.strokeStyle = color;
    context.stroke();
    const glyph = Math.round(frame * 0.78);
    context.drawImage(tinted(await svgImage(entry.icon), glyph, color), margin + (frame - glyph) / 2, margin + (frame - glyph) / 2);
    if (entry.badge) {
      const radius = frame * 16 / 120;
      const cx = margin + frame - radius + frame * 9 / 120;
      const cy = margin + radius - frame * 9 / 120;
      context.beginPath();
      context.arc(cx, cy, radius - border / 2, 0, Math.PI * 2);
      context.fillStyle = '#fff';
      context.fill();
      context.lineWidth = border;
      context.strokeStyle = color;
      context.stroke();
      const inner = Math.round(radius * 2 * 19 / 32);
      context.drawImage(tinted(await svgImage(entry.badge), inner, color), cx - inner / 2, cy - inner / 2);
    }
    return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Pictogramme impossible à dessiner'))), 'image/png'));
  }

  const blobToDataUrl = blob => new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });

  /** Images à substituer : { capacities: { index: Blob }, totem: Blob|null } ou null sans pictogramme. */
  async function pictoImages(character) {
    const entries = (await mapping())?.characters?.[character.id];
    if (!entries) return null;
    const capacities = {};
    for (const [index, capacity] of (character.capacities ?? []).entries()) {
      const entry = entries[String(index + 1)];
      if (entry) capacities[index] = await renderPicto(entry, SUIT[String(capacity.cost?.color ?? '').toLowerCase()] ?? '#555555');
    }
    const totem = entries.totem ? await renderPicto(entries.totem, TOTEM) : null;
    return { capacities, totem };
  }

  /* --- Fiche A4 / PDF ---------------------------------------------------------------- */
  /** Copie du personnage dont les images de capacités et du totem sont les pictogrammes. */
  async function forPrint(character) {
    if (!enabled() || !character || character.isCreature) return character;
    const images = await pictoImages(character).catch(() => null);
    if (!images) return character;
    const copy = structuredClone(character);
    for (const [index, blob] of Object.entries(images.capacities)) copy.capacities[index].image = await blobToDataUrl(blob);
    if (images.totem && copy.totem) copy.totem.image = await blobToDataUrl(images.totem);
    return copy;
  }

  /* --- Archive ZIP (méthode « stockée », sans dépendance) ----------------------------- */
  const CRC = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    return table;
  })();
  const crc32 = bytes => { let c = 0xffffffff; for (const byte of bytes) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  function zip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [], central = [];
    let offset = 0;
    for (const { name, data } of files) {
      const path = encoder.encode(name), crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, path.length, 2], [28, 0, 2]]
        .forEach(([at, value, width]) => (width === 4 ? local.setUint32(at, value, true) : local.setUint16(at, value, true)));
      const head = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, path.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
        .forEach(([at, value, width]) => (width === 4 ? head.setUint32(at, value, true) : head.setUint16(at, value, true)));
      chunks.push(new Uint8Array(local.buffer), path, data);
      central.push(new Uint8Array(head.buffer), path);
      offset += 30 + path.length + data.length;
    }
    const size = central.reduce((total, part) => total + part.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, offset, 4]]
      .forEach(([at, value, width]) => (width === 4 ? end.setUint32(at, value, true) : end.setUint16(at, value, true)));
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  const bytesOf = async url => { const response = await fetch(url); if (!response.ok) throw new Error(url); return new Uint8Array(await response.arrayBuffer()); };

  /** Archive de la fiche avec les pictogrammes comme images de capacités et du totem. */
  async function archiveWithPictos(id, prefix) {
    const list = await (await fetch(`${prefix}/data/characters.json`)).json();
    const character = list.find(item => item.id === id);
    if (!character) return null;
    const images = await pictoImages(character);
    if (!images) return null;
    const sheet = structuredClone(character);
    SITE_KEYS.forEach(key => delete sheet[key]);
    const files = [];
    const json = value => new TextEncoder().encode(JSON.stringify(value, null, 2) + '\n');
    // Les images du site portent une empreinte de cache (portrait.0123456789abcdef.png) : l'archive
    // reprend les noms d'origine (portrait.png), comme l'archive publiée.
    const keep = async ref => {
      if (typeof ref !== 'string' || !ref.startsWith('/assets/')) return ref;
      const clean = ref.replace(/\.[0-9a-f]{16}(?=\.[a-z0-9]+$)/i, '');
      files.push({ name: clean.slice(1), data: await bytesOf(ref) });
      return clean;
    };
    sheet.portrait = await keep(sheet.portrait);
    for (const [index, capacity] of (sheet.capacities ?? []).entries()) {
      const blob = images.capacities[index];
      if (!blob) { capacity.image = await keep(capacity.image); continue; }
      capacity.image = `/assets/${id}/capacity-${index + 1}.png`;
      files.push({ name: capacity.image.slice(1), data: new Uint8Array(await blob.arrayBuffer()) });
    }
    if (sheet.totem) {
      if (images.totem) {
        sheet.totem.image = `/assets/${id}/totem.png`;
        files.push({ name: sheet.totem.image.slice(1), data: new Uint8Array(await images.totem.arrayBuffer()) });
      } else sheet.totem.image = await keep(sheet.totem.image);
    }
    files.unshift({ name: `${id}.rpsheet.json`, data: json(sheet) });
    if (character.catalog) files.push({ name: 'metadata.json', data: json(character.catalog) });
    return zip(files);
  }

  // « Télécharger une copie » : en mode Pictogrammes, l'archive est reconstruite avec les pictogrammes.
  document.addEventListener('click', async event => {
    const link = event.target.closest?.('a[download][href]');
    const match = link && /^(\/en)?\/downloads\/([a-z0-9-]+)\.zip$/.exec(link.getAttribute('href'));
    if (!match || !enabled() || link.dataset.pictoBusy) return;
    event.preventDefault();
    const label = link.textContent;
    link.dataset.pictoBusy = '1';
    link.textContent = english() ? 'Preparing pictograms…' : 'Préparation des pictogrammes…';
    try {
      const archive = await archiveWithPictos(match[2], match[1] ?? '');
      if (!archive) { location.assign(link.href); return; }
      const url = URL.createObjectURL(archive);
      const download = Object.assign(document.createElement('a'), { href: url, download: `${match[2]}-${english() ? 'pictograms' : 'pictogrammes'}.zip` });
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) {
      console.error('Pictogrammes', error);
      location.assign(link.href);
    } finally {
      link.textContent = label;
      delete link.dataset.pictoBusy;
    }
  }, true);

  window.CardenveilPictoExport = { enabled, forPrint, renderPicto, archiveWithPictos, zip };
})();
