// Archivio locale nel browser (IndexedDB): l'ultimo pacchetto caricato e le decisioni
// prese nell'app che la pipeline non ha ancora ricevuto. Nessun dato lascia il dispositivo.

const DB = 'family-dragons'
const STORE = 'documents'
const VERSION = 2

function open(indexedDB) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(req?.result)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

// Copia via JSON: i valori arrivano spesso come oggetti reattivi di Vue, che IndexedDB
// e structuredClone rifiutano. I dati sono JSON puro.
const plain = (v) => JSON.parse(JSON.stringify(v))

/** Archivio chiave -> valore. Senza IndexedDB (o nei test) resta in memoria. */
export function createStore(indexedDB = globalThis.indexedDB) {
  if (!indexedDB) {
    const mem = new Map()
    return {
      get: async (k) => (mem.has(k) ? plain(mem.get(k)) : null),
      set: async (k, v) => void mem.set(k, plain(v)),
      del: async (k) => void mem.delete(k)
    }
  }
  let db = null
  const conn = async () => (db ??= await open(indexedDB))
  return {
    get: async (k) => (await tx(await conn(), 'readonly', (s) => s.get(k))) ?? null,
    set: async (k, v) => tx(await conn(), 'readwrite', (s) => s.put(plain(v), k)),
    del: async (k) => tx(await conn(), 'readwrite', (s) => s.delete(k))
  }
}
