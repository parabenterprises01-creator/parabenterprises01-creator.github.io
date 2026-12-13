/* Shayanam "voices of loved ones": recordings made by parents on this phone.
 * Everything stays in this phone's own storage (IndexedDB). Nothing is uploaded.
 * The parent PIN is a simple lock against little fingers, kept only as a hash.
 */
'use strict';

(function () {
  const DB = 'shayanam_voices';
  const STORE = 'recs';
  const DATA = 'data';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!('indexedDB' in window) || !window.indexedDB) { reject(new Error('no-idb')); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(DATA)) db.createObjectStore(DATA, { keyPath: 'id' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }

  // Two stores: small "recs" rows for the list, and the heavy audio in "data", read only when played.
  function tx(stores, mode, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      const req = fn(...stores.map((n) => t.objectStore(n)));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  const toHex = (buf) => Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');

  window.SyVoices = {
    MAX_BYTES: 40 * 1024 * 1024,        // about 40 MB per recording is plenty for a long story
    MAX_SECONDS: 20 * 60,               // a recording stops by itself after 20 minutes
    list: () => tx([STORE], 'readonly', (st) => st.getAll()).then((a) => (a || []).sort((x, y) => x.created - y.created)),
    getData: (id) => tx([DATA], 'readonly', (st) => st.get(id)).then((r) => (r ? r.data : null)),
    add: (meta, data) => tx([STORE, DATA], 'readwrite', (st, dt) => { dt.put({ id: meta.id, data }); st.put(meta); }),
    remove: (id) => tx([STORE, DATA], 'readwrite', (st, dt) => { dt.delete(id); st.delete(id); }),
    clear: () => tx([STORE, DATA], 'readwrite', (st, dt) => { dt.clear(); st.clear(); }),
    newId: () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    persist() {
      try { return navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(() => false) : Promise.resolve(false); }
      catch (e) { return Promise.resolve(false); }
    },
    async hashPin(pin) {
      const msg = 'shayanam-pin-v1:' + pin;
      try {
        if (window.crypto && crypto.subtle && window.TextEncoder) {
          return 's:' + toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg)));
        }
      } catch (e) { /* fall through: some older phones block crypto.subtle on plain pages */ }
      let h = 5381;
      for (let i = 0; i < msg.length; i++) h = ((h * 33) ^ msg.charCodeAt(i)) >>> 0;
      return 'd:' + h.toString(16);
    },
    canRecord: () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder),
  };
})();
