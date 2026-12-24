// État central de la Forge : la liste des enregistrements et les commandes qui les modifient.
// Les composants lisent cet état et appellent ces commandes ; ils ne touchent jamais au dépôt.
import * as records from '../model/records.js';
import { importFile, parseImport } from '../model/io.js';

const SAVE_DELAY = 500;

function setPath(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((node, key) => node[key], target);
  parent[last] = value;
}

/**
 * @param repository dépôt (voir repository.js)
 * @param options.editExisting() vrai si les fiches chargées depuis le site sont modifiables
 * @param options.normalize(sheet) appliqué en place après chaque modification d'un brouillon
 *        (ex. réécrire les bonus de compétence) ; le store ne connaît aucune règle de jeu.
 */
export function createForgeStore(repository, { normalize = () => {}, editExisting = () => false } = {}) {
  const normalizeRecord = record => normalize(record.sheet, record.kind ?? 'character');
  let list = $state([]);
  let ready = $state(false);
  let loadError = $state('');
  let saveState = $state('saved'); // 'saved' | 'pending' | 'saving' | 'error'
  const pending = new Map();
  let timer = null;

  const find = id => list.find(record => record.id === id) ?? null;
  const replace = record => {
    const index = list.findIndex(item => item.id === record.id);
    if (index === -1) list = [record, ...list];
    else list[index] = record;
  };

  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (!pending.size) return;
    const batch = [...pending.values()];
    pending.clear();
    saveState = 'saving';
    try {
      for (const record of batch) await repository.put($state.snapshot(record));
      saveState = pending.size ? 'pending' : 'saved';
    } catch (error) {
      batch.forEach(record => pending.has(record.id) || pending.set(record.id, record));
      saveState = 'error';
      console.error('Forge : enregistrement impossible', error);
    }
  }

  function schedule(record) {
    pending.set(record.id, record);
    saveState = 'pending';
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY);
  }

  async function persistNow(record) {
    replace(record);
    pending.set(record.id, record);
    await flush();
    return record;
  }

  /** Plusieurs champs en une seule modification (ex. appliquer tous les calculs). */
  function updateMany(id, changes) {
    const current = find(id);
    if (!records.isEditable(current, editExisting()) || !changes.length) return;
    const next = records.editSheet($state.snapshot(current), sheet => { changes.forEach(({ path, value }) => setPath(sheet, path, value)); normalize(sheet, current.kind ?? 'character'); });
    replace(next);
    schedule(next);
  }

  async function load() {
    try {
      list = records.sortRecords(await repository.list());
      loadError = '';
    } catch (error) {
      loadError = `Impossible de lire les personnages enregistrés dans ce navigateur (${error.message}).`;
    }
    ready = true;
  }

  repository.subscribe(async ({ type, id }) => {
    if (pending.has(id)) return;
    if (type === 'remove') list = list.filter(record => record.id !== id);
    else { const record = await repository.get(id); if (record) replace(record); }
  });

  return {
    get records() { return list; },
    get ready() { return ready; },
    get loadError() { return loadError; },
    get saveState() { return saveState; },
    find,
    load,
    flush,

    async create(kind = 'character') {
      const record = records.createRecord({ kind });
      normalizeRecord(record);
      return persistNow(record);
    },

    /** Modifie un champ de la fiche (chemin « identity.nom ») avec sauvegarde différée. */
    update(id, path, value) {
      updateMany(id, [{ path, value }]);
    },
    updateMany,

    async setMode(id, mode) {
      const current = find(id);
      if (current && current.status === records.STATUS.DRAFT) await persistNow({ ...$state.snapshot(current), mode });
    },

    /** Remplace toute la fiche d'un brouillon (import fusionné, annulation d'import). */
    setSheet(id, nextSheet) {
      const current = find(id);
      if (!records.isEditable(current, editExisting())) return;
      const next = records.editSheet($state.snapshot(current), sheet => {
        for (const key of Object.keys(sheet)) delete sheet[key];
        Object.assign(sheet, JSON.parse(JSON.stringify(nextSheet)));
        normalize(sheet, current.kind ?? 'character');
      });
      replace(next);
      schedule(next);
    },

    async rename(id, name) {
      const current = find(id);
      if (records.isEditable(current, editExisting())) await persistNow(records.rename($state.snapshot(current), name));
    },
    async validate(id) {
      const current = find(id);
      if (current) await persistNow(records.validate($state.snapshot(current)));
    },
    async reopen(id) {
      const current = find(id);
      if (current) await persistNow(records.reopen($state.snapshot(current)));
    },
    async duplicate(id) {
      const current = find(id);
      return current ? persistNow(records.duplicate($state.snapshot(current))) : null;
    },
    async remove(id) {
      pending.delete(id);
      await repository.remove(id);
      list = list.filter(record => record.id !== id);
    },

    /**
     * Charge les PJ du catalogue et les PNJ du bestiaire publiés sur le site.
     * Une fiche déjà chargée n'est jamais écrasée : les modifications locales sont conservées.
     * @param sources [{ url, kind }] ; fetchText(url) retourne le texte JSON.
     */
    async loadExisting(sources, fetchText) {
      const report = { created: 0, skipped: 0, errors: [] };
      const known = new Set(list.filter(records.isExisting).map(record => record.origin.key));
      const batch = [];
      for (const { url, kind } of sources) {
        let parsed;
        try { parsed = parseImport(await fetchText(url), url); } catch (error) { report.errors.push(`${url} : ${error.message}`); continue; }
        report.errors.push(...parsed.errors);
        for (const { sheet } of parsed.sheets) {
          const key = `${kind}:${sheet.id}`;
          if (known.has(key)) { report.skipped += 1; continue; }
          known.add(key);
          batch.push(records.newRecord(sheet, { origin: { type: 'site', key, url }, kind }));
        }
      }
      for (const record of batch) { replace(record); pending.set(record.id, record); }
      await flush();
      report.created = batch.length;
      return report;
    },

    /**
     * Copie du site jamais modifiée dans la Forge : remplacée par la version publiée actuelle (portrait, textes…),
     * sans changer ses dates ni son étape de préparation.
     */
    async refreshFromSite(id, sheet) {
      const current = find(id);
      if (!current) return null;
      const next = { ...$state.snapshot(current), sheet };
      replace(next);
      pending.set(next.id, next);
      await flush();
      return find(id);
    },

    /**
     * Après publication sur le site : la fiche devient la copie à jour du personnage publié
     * (identifiant du site, plus de modification en attente de publication).
     */
    async markPublished(id, siteId, now = new Date().toISOString()) {
      const current = find(id);
      if (!current) return null;
      const snapshot = $state.snapshot(current);
      const sheet = { ...snapshot.sheet, id: siteId };
      const prep = Object.fromEntries(Object.entries(snapshot.prep ?? {}).map(([step, value]) => [step, { ...value, published: true }]));
      const creature = snapshot.kind === records.KINDS.CREATURE;
      const origin = { type: 'site', key: `${creature ? 'creature' : 'character'}:${siteId}`, url: creature ? '/data/bestiaire/all.json' : '/data/characters.json' };
      return persistNow({ ...snapshot, sheet, prep, origin, createdAt: now, updatedAt: now });
    },

    /**
     * Résultat d'une étape de préparation pour le site (archiveur, résumé, pictogrammes).
     * Rangé hors de la fiche, sans changer la date de modification de la fiche.
     */
    async setPrep(id, step, value) {
      const current = find(id);
      if (!current) return null;
      await flush();
      const snapshot = $state.snapshot(find(id));
      return persistNow({ ...snapshot, prep: { ...(snapshot.prep ?? {}), [step]: value } });
    },

    /** Importe des fichiers ; chaque fiche valide devient un nouveau brouillon. */
    async importFiles(files) {
      const report = { created: [], errors: [], notices: [] };
      for (const file of files) {
        const { sheets, errors } = await importFile(file);
        report.errors.push(...errors);
        for (const { sheet, issues, notices, kind } of sheets) {
          // Pas de normalisation à l'import : une fiche réexportée telle quelle reste identique.
          const record = records.newRecord(sheet, { origin: { type: 'import', fileName: file.name }, kind: kind ?? 'character' });
          await persistNow(record);
          report.created.push(record);
          const name = sheet.identity?.nom || file.name;
          notices.forEach(text => report.notices.push(`${name} : ${text}`));
          const unknown = issues.filter(issue => issue.code === 'unknown').map(issue => issue.path);
          if (unknown.length) report.notices.push(`${name} : champs non standard conservés (${unknown.slice(0, 6).join(', ')}${unknown.length > 6 ? '…' : ''}).`);
        }
      }
      return report;
    },
  };
}
