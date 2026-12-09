import { describe, expect, it } from 'vitest'
import { createBrowserRepository, createLocalRepository, createMemoryStorage, InvalidDataError, STORAGE_KEY } from '../src/data/repository.js'
import { decryptExport, encryptExport } from '../src/data/encrypted-export.js'
import { demoData } from '../src/data/demo.js'
import { emptyData } from '../src/domain/model.js'

describe('repository locale', () => {
  it('restituisce un documento vuoto la prima volta', async () => {
    const repo = createLocalRepository(createMemoryStorage())
    expect(await repo.load()).toEqual(emptyData())
  })

  it('salva e ricarica', async () => {
    const repo = createLocalRepository(createMemoryStorage())
    const data = demoData('2026-12')
    await repo.save(data)
    expect(await repo.load()).toEqual(data)
    await repo.clear()
    expect(await repo.load()).toEqual(emptyData())
  })

  it('rifiuta di salvare dati non validi', async () => {
    const repo = createLocalRepository(createMemoryStorage())
    const data = demoData('2026-12')
    data.accounts[0].currency = 'USD'
    await expect(repo.save(data)).rejects.toBeInstanceOf(InvalidDataError)
  })
})

describe('export cifrato', () => {
  const fast = { iterations: 1000 }

  it('andata e ritorno con la passphrase giusta', async () => {
    const data = demoData('2026-12')
    const file = await encryptExport(data, 'una passphrase lunga', fast)
    expect(file).not.toContain('Conto comune')
    expect(await decryptExport(file, 'una passphrase lunga')).toEqual(data)
  })

  it('fallisce con la passphrase sbagliata', async () => {
    const file = await encryptExport(demoData('2026-12'), 'una passphrase lunga', fast)
    await expect(decryptExport(file, 'sbagliata!!')).rejects.toThrow('Passphrase errata')
  })

  it('rifiuta passphrase corte e file estranei', async () => {
    await expect(encryptExport(demoData('2026-12'), 'corta')).rejects.toThrow('almeno 8')
    await expect(decryptExport('{"a":1}', 'qualunque')).rejects.toThrow('non è un export')
    await expect(decryptExport('non json', 'qualunque')).rejects.toThrow('non è un export valido')
  })

  it('due export degli stessi dati sono diversi (sale e IV casuali)', async () => {
    const data = demoData('2026-12')
    const a = await encryptExport(data, 'una passphrase lunga', fast)
    const b = await encryptExport(data, 'una passphrase lunga', fast)
    expect(a).not.toBe(b)
  })
})

describe('repository IndexedDB', () => {
  it('salva, ricarica e cancella', async () => {
    const { IDBFactory } = await import('fake-indexeddb')
    const repo = createBrowserRepository({ indexedDB: new IDBFactory(), storage: createMemoryStorage() })
    expect(await repo.load()).toEqual(emptyData())
    const data = demoData('2026-12')
    await repo.save(data)
    expect(await repo.load()).toEqual(data)
    await repo.clear()
    expect(await repo.load()).toEqual(emptyData())
  })

  it('sposta i dati dal localStorage al primo avvio', async () => {
    const { IDBFactory } = await import('fake-indexeddb')
    const storage = createMemoryStorage()
    const data = demoData('2026-12')
    await createLocalRepository(storage).save(data)
    const repo = createBrowserRepository({ indexedDB: new IDBFactory(), storage })
    expect(await repo.load()).toEqual(data)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
    expect(await repo.load()).toEqual(data)
  })

  it('senza IndexedDB ripiega sul localStorage', async () => {
    const storage = createMemoryStorage()
    const repo = createBrowserRepository({ indexedDB: null, storage })
    await repo.save(demoData('2026-12'))
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull()
  })
})

describe('export cifrato con molti dati', () => {
  it('cifra e decifra un documento di diversi MB', async () => {
    const data = demoData('2026-12')
    const base = data.transactions[1]
    for (let i = 0; i < 20000; i++) {
      data.transactions.push({ ...base, id: `big${i}`, note: 'x'.repeat(100) })
    }
    const file = await encryptExport(data, 'una passphrase lunga', { iterations: 1000 })
    expect(file.length).toBeGreaterThan(3_000_000)
    const back = await decryptExport(file, 'una passphrase lunga')
    expect(back.transactions).toHaveLength(data.transactions.length)
  })
})
