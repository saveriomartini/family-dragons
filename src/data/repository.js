// Repository: l'UNICO punto in cui l'app legge e scrive i dati.
//
// Contratto (asincrono apposta, perché un backend lo sarà):
//   load(): Promise<FamilyData>   → documento salvato, o emptyData() se non c'è nulla
//   save(data): Promise<void>     → rifiuta dati non validi
//   clear(): Promise<void>
//
// v1: createLocalRepository (localStorage del browser).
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
