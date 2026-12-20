// Local storage for Teach-Back Review (IndexedDB, this browser only).
// Two stores: "subs" holds transcripts and edits, "media" holds optional copies of the videos.
const DB_NAME = 'teach-back-review';
const DB_VERSION = 1;
let dbp = null;

function open() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('subs')) db.createObjectStore('subs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Storage transaction aborted'));
  }));
}

const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export const store = {
  async available() {
    try { await open(); return true; } catch (e) { return false; }
  },
  allSubs() { return tx('subs', 'readonly', (s) => wrap(s.getAll())); },
  putSub(sub) { return tx('subs', 'readwrite', (s) => { s.put(sub); }); },
  deleteSub(id) { return tx('subs', 'readwrite', (s) => { s.delete(id); }); },
  putMedia(id, blob) { return tx('media', 'readwrite', (s) => { s.put({ id, blob }); }); },
  async getMedia(id) { const r = await tx('media', 'readonly', (s) => wrap(s.get(id))); return r ? r.blob : null; },
  deleteMedia(id) { return tx('media', 'readwrite', (s) => { s.delete(id); }); },
  async clearAll() {
    await tx('subs', 'readwrite', (s) => { s.clear(); });
    await tx('media', 'readwrite', (s) => { s.clear(); });
  },
  async estimate() {
    if (navigator.storage && navigator.storage.estimate) {
      try { return await navigator.storage.estimate(); } catch (e) { return null; }
    }
    return null;
  },
  async persist() {
    if (navigator.storage && navigator.storage.persist) {
      try { return await navigator.storage.persist(); } catch (e) { return false; }
    }
    return false;
  },
};
