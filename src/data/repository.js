// Repository: l'UNICO punto in cui l'app legge e scrive i dati.
//
// Contratto (asincrono apposta, perché un backend lo sarà):
//   load(): Promise<FamilyData>   → documento salvato, o emptyData() se non c'è nulla
//   save(data): Promise<void>     → rifiuta dati non validi
//   clear(): Promise<void>
//
// Nel browser: createBrowserRepository (IndexedDB: spazio ampio, adatto ad anni di movimenti).
// createLocalRepository (localStorage, ~5 MB) resta per i test e come ripiego.
// Più avanti: createApiRepository con lo stesso contratto; la UI non cambia.

import { emptyData, validateData } from '../domain/model.js'

export const STORAGE_KEY = 'family-dragons:v1'

export function createLocalRepository(storage = globalThis.localStorage, key = STORAGE_KEY) {
  return {
    async load() {
      const raw = storage.getItem(key)
      if (raw == null) return emptyData()
      const data = JSON.parse(raw)
      const errors = validateData(data)
      if (errors.length) throw new InvalidDataError(errors)
      return data
    },
    async save(data) {
      const errors = validateData(data)
      if (errors.length) throw new InvalidDataError(errors)
      storage.setItem(key, JSON.stringify(data))
    },
    async clear() {
      storage.removeItem(key)
    }
  }
}

/** Storage in memoria con la stessa interfaccia di localStorage (test, anteprime). */
export function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  }
}

export class InvalidDataError extends Error {
  constructor(errors) {
    super(`Dati non validi:\n- ${errors.join('\n- ')}`)
    this.name = 'InvalidDataError'
    this.errors = errors
  }
}

const DB_NAME = 'family-dragons'
const STORE = 'documents'
const DOC_KEY = 'family'

function openDb(indexedDB) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function run(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/**
 * Repository su IndexedDB. Al primo avvio sposta qui i dati eventualmente salvati
 * nel localStorage dalla versione precedente. Senza IndexedDB ripiega sul localStorage.
 */
export function createBrowserRepository({ indexedDB = globalThis.indexedDB, storage = globalThis.localStorage } = {}) {
  if (!indexedDB) return createLocalRepository(storage)
  const legacy = createLocalRepository(storage)
  let dbPromise = null
  const db = () => (dbPromise ??= openDb(indexedDB))

  return {
    async load() {
      let data = await run(await db(), 'readonly', (s) => s.get(DOC_KEY))
      if (data == null && storage?.getItem(STORAGE_KEY) != null) {
        data = await legacy.load()
        await this.save(data)
        await legacy.clear()
      }
      if (data == null) return emptyData()
      const errors = validateData(data)
      if (errors.length) throw new InvalidDataError(errors)
      return data
    },
    async save(data) {
      const errors = validateData(data)
      if (errors.length) throw new InvalidDataError(errors)
      await run(await db(), 'readwrite', (s) => s.put(JSON.parse(JSON.stringify(data)), DOC_KEY))
    },
    async clear() {
      await run(await db(), 'readwrite', (s) => s.delete(DOC_KEY))
      await legacy.clear()
    }
  }
}
