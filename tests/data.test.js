import { readFileSync } from 'node:fs'
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { decryptBundle, encryptBundle } from '../src/data/bundle.js'
import { decisionsFile, reconcile, setDecision } from '../src/data/decisions.js'
import { demoBundle } from '../src/data/demo.js'
import { createStore } from '../src/data/store.js'

describe('file cifrato della pipeline', () => {
  it('legge un file creato dalla pipeline Python (fd export)', async () => {
    const text = readFileSync(new URL('./fixtures/esempio-dalla-pipeline.fdm', import.meta.url), 'utf8')
    const b = await decryptBundle(text, 'passphrase-di-esempio')
    expect(b.meta.esempio).toBe(true)
    expect(b.piano.length).toBe(3)
  })

  it('andata e ritorno, passphrase sbagliata, file estraneo', async () => {
    const b = demoBundle('2026-12-12')
    const text = await encryptBundle(b, 'una-passphrase', { iterations: 1000 })
    expect(text).not.toContain('SUPERMERCATO')
    expect(await decryptBundle(text, 'una-passphrase')).toEqual(b)
    await expect(decryptBundle(text, 'sbagliata')).rejects.toThrow('Passphrase errata')
    await expect(decryptBundle('{"format":"altro"}', 'x')).rejects.toThrow('non è un file dati')
    await expect(decryptBundle('ciao', 'x')).rejects.toThrow('non è un file dati')
  })
})

describe('decisioni', () => {
  it('file per il lake nel formato atteso dalla pipeline', () => {
    let p = setDecision({}, 'musica', 'da disdire', '2026-12-12T10:00:00.000Z')
    p = setDecision(p, 'video', null, '2026-12-12T10:01:00.000Z')
    const f = JSON.parse(decisionsFile(p, '2026-12-12T10:02:00.000Z'))
    expect(f.format).toBe('family-dragons/decisioni')
    expect(f.decisioni).toEqual([
      { voce: 'musica', decisione: 'da disdire', decisa_il: '2026-12-12T10:00:00.000Z' },
      { voce: 'video', decisione: null, decisa_il: '2026-12-12T10:01:00.000Z' }
    ])
    expect(() => setDecision({}, 'x', 'forse')).toThrow()
  })

  it('le decisioni rientrate dalla pipeline escono dalla coda', () => {
    const p = setDecision({}, 'musica', 'da disdire', '2026-12-12T10:00:00.000Z')
    const voci = [{ id: 'musica', decisione: 'da disdire', decisione_app_il: '2026-12-12T10:00:00' }]
    expect(reconcile(p, voci)).toEqual({})
    expect(reconcile(p, [{ id: 'musica', decisione: 'tengo', decisione_app_il: null }])).toEqual(p)
    expect(reconcile(p, [])).toEqual({}) // voce sparita
  })
})

describe('archivio locale', () => {
  it('IndexedDB e memoria', async () => {
    for (const store of [createStore(), createStore(null)]) {
      expect(await store.get('bundle')).toBeNull()
      await store.set('bundle', { a: 1 })
      expect(await store.get('bundle')).toEqual({ a: 1 })
      await store.del('bundle')
      expect(await store.get('bundle')).toBeNull()
    }
  })
})
