// Dépôt des personnages de la Forge.
//
// Interface (toute implémentation doit la respecter, ex. une future API distante) :
//   list()          → Promise<Record[]>
//   get(id)         → Promise<Record|null>
//   put(record)     → Promise<Record>
//   remove(id)      → Promise<void>
//   subscribe(fn)   → () => void      fn({ type: 'put'|'remove', id }) pour les changements externes
//
// L'implémentation locale utilise IndexedDB, dans une base distincte de celle de l'Atelier.
import { migrateRecord } from '../model/records.js';

const DB_NAME = 'cardenveil-forge-v1';
const STORE = 'characters';
const CHANNEL = 'cardenveil-forge';

const snapshot = value => JSON.parse(JSON.stringify(value));

export function createIndexedDbRepository({ dbName = DB_NAME, indexedDB = globalThis.indexedDB } = {}) {
  let database;
  const open = () => database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;

  async function run(mode, action) {
    const tx = (await open()).transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Transaction annulée'));
    });
  }

  return {
    async list() {
      return ((await run('readonly', store => store.getAll())) ?? []).map(migrateRecord).filter(Boolean);
    },
    async get(id) {
      return migrateRecord(await run('readonly', store => store.get(id))) ?? null;
    },
    async put(record) {
      const value = snapshot(record);
      await run('readwrite', store => store.put(value));
      channel?.postMessage({ type: 'put', id: value.id });
      return value;
    },
    async remove(id) {
      await run('readwrite', store => store.delete(id));
      channel?.postMessage({ type: 'remove', id });
    },
    subscribe(handler) {
      if (!channel) return () => {};
      const listener = event => handler(event.data);
      channel.addEventListener('message', listener);
      return () => channel.removeEventListener('message', listener);
    },
  };
}

/** Dépôt en mémoire, pour les tests et en repli si IndexedDB est indisponible. */
export function createMemoryRepository(initial = []) {
  const records = new Map(initial.map(record => [record.id, snapshot(record)]));
  return {
    async list() { return [...records.values()].map(snapshot); },
    async get(id) { return records.has(id) ? snapshot(records.get(id)) : null; },
    async put(record) { records.set(record.id, snapshot(record)); return snapshot(record); },
    async remove(id) { records.delete(id); },
    subscribe() { return () => {}; },
  };
}
