import { describe, expect, it } from 'vitest'
import { emptyData, validateData } from '../src/domain/model.js'
import {
  drilldown, incomeForMonth, isActiveIn, linkIndex, monthPlan, monthlyQuota, upcomingRenewals, validateCommitments
} from '../src/domain/commitments.js'
import { loadRules } from '../src/domain/rules.js'

// Dati inventati: una famiglia di fantasia con un mutuo trimestrale, un abbonamento
// annuale, uno mensile pagato dentro la bolletta del telefono e qualche spesa variabile.
function sample() {
  const d = emptyData()
  d.members = [{ id: 'm', name: 'Demo' }]
  d.accounts = [{ id: 'a', name: 'Conto', type: 'current', currency: 'CHF', ownerIds: ['m'], openingBalance: 0 }]
  d.categories = [
    { id: 'stip', name: 'Stipendi', kind: 'income', group: 'Entrate' },
    { id: 'extra', name: 'Regali', kind: 'income', group: 'Entrate' },
    { id: 'mutuo', name: 'Mutuo', kind: 'expense', group: 'Casa' },
    { id: 'tel', name: 'Telefono', kind: 'expense', group: 'Casa' },
    { id: 'spesa', name: 'Spesa', kind: 'expense', group: 'Cibo' },
    { id: 'rist', name: 'Ristoranti', kind: 'expense', group: 'Cibo' },
    { id: 'sport', name: 'Sport', kind: 'expense', group: 'Tempo libero' }
  ]
  let n = 0
  const tx = (date, kind, amount, categoryId, merchant) => d.transactions.push({
    id: `t${++n}`, kind, date, accountId: 'a', amount, categoryId, merchant, merchantKey: merchant.toUpperCase()
  })
  for (const m of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) {
    tx(`${m}-25`, 'income', 600000, 'stip', 'Datore demo')
    tx(`${m}-28`, 'expense', 12000, 'tel', 'Telefonia demo')
  }
  tx('2026-03-31', 'expense', 360000, 'mutuo', 'Banca demo')
  tx('2026-06-30', 'expense', 360000, 'mutuo', 'Banca demo')
  tx('2025-11-20', 'expense', 120000, 'sport', 'Palestra demo')
  tx('2026-07-01', 'income', 600000, 'stip', 'Datore demo')
  tx('2026-07-02', 'income', 100000, 'extra', 'Nonni demo')
  tx('2026-07-03', 'expense', 15000, 'spesa', 'Super demo')
  tx('2026-07-04', 'expense', 8000, 'rist', 'Pizzeria demo')
  tx('2026-07-05', 'income', 3000, 'rist', 'Amico demo') // un amico restituisce la sua parte
  tx('2026-07-06', 'expense', 4000, null, 'Sconosciuto demo')
  d.commitments = [
    { id: 'c-mutuo', name: 'Mutuo', type: 'mandatory', group: 'Casa', frequency: 'quarterly', match: { categoryIds: ['mutuo'] } },
    { id: 'c-tel', name: 'Telefonia', type: 'subscription', group: 'Casa', frequency: 'monthly', match: { merchant: [{ contains: 'TELEFONIA DEMO' }] } },
    { id: 'c-app', name: 'App AI', type: 'subscription', frequency: 'monthly', amount: 1800, containerId: 'c-tel', paidVia: 'Telefonia (App Store)' },
    { id: 'c-gym', name: 'Palestra', type: 'mandatory', frequency: 'yearly', amount: 120000, match: { merchant: [{ contains: 'PALESTRA' }] },
      renewals: [{ date: '2025-11-20', noticeDays: 30 }] },
    { id: 'c-old', name: 'Vecchio corso', type: 'mandatory', frequency: 'monthly', amount: 5000, endMonth: '2026-05' }
  ]
  d.settings = { incomeCategoryIds: ['stip'] }
  return d
}

describe('voci ricorrenti', () => {
  it('i dati con voci ricorrenti sono validi', () => {
    expect(validateData(sample())).toEqual([])
  })

  it('valida tipo, contenitore e categorie', () => {
    const errors = validateCommitments([
      { id: 'x', name: 'X', type: 'altro' },
      { id: 'y', name: 'Y', type: 'mandatory', containerId: 'z', match: { categoryIds: ['nope'] } }
    ], new Set(['a']))
    expect(errors).toContain('Voce x: tipo non valido')
    expect(errors).toContain('Voce y: contenitore sconosciuto')
    expect(errors).toContain('Voce y: categoria sconosciuta nope')
  })

  it('rispetta inizio e fine', () => {
    expect(isActiveIn({ endMonth: '2026-05' }, '2026-05')).toBe(true)
    expect(isActiveIn({ endMonth: '2026-05' }, '2026-06')).toBe(false)
    expect(isActiveIn({ startMonth: '2026-03' }, '2026-02')).toBe(false)
    expect(isActiveIn({ status: 'ended' }, '2026-01')).toBe(false)
  })

  it('collega i movimenti per categoria o per esercente, mai le entrate', () => {
    const d = sample()
    const index = linkIndex(d)
    const linked = (merchant) => d.transactions.filter((t) => t.merchant === merchant).map((t) => index.get(t.id))
    expect(new Set(linked('Banca demo'))).toEqual(new Set(['c-mutuo']))
    expect(new Set(linked('Telefonia demo'))).toEqual(new Set(['c-tel']))
    expect(linked('Datore demo').every((x) => x === undefined)).toBe(true)
  })

  it('quota mensile: trimestrale dallo storico, annuale e mensile fisse, finita = 0', () => {
    const d = sample()
    const q = (id) => monthlyQuota(d, d.commitments.find((c) => c.id === id), '2026-07')
    expect(q('c-mutuo')).toBe(Math.round(720000 / 12)) // 2 rate negli ultimi 12 mesi
    expect(q('c-tel')).toBe(12000) // mensile: mediana dei mesi pagati
    expect(q('c-gym')).toBe(10000)
    expect(q('c-old')).toBe(0)
  })

  it('mensile appena iniziata: vale già il prezzo pieno', () => {
    const d = sample()
    d.transactions.push({ id: 'new1', kind: 'expense', date: '2026-06-13', accountId: 'a', amount: 2120, merchant: 'Streaming demo', merchantKey: 'STREAMING DEMO' })
    const c = { id: 'c-stream', name: 'Streaming', type: 'subscription', frequency: 'monthly', match: { merchant: [{ contains: 'STREAMING DEMO' }] } }
    d.commitments.push(c)
    expect(monthlyQuota(d, c, '2026-07')).toBe(2120)
  })

  it('entrate previste: media degli ultimi 6 mesi, ma vale il reale se è di più', () => {
    const d = sample()
    expect(incomeForMonth(d, '2026-07', ['stip'])).toEqual({ expected: 600000, actual: 600000, used: 600000 })
    expect(incomeForMonth(d, '2026-08', ['stip']).actual).toBe(0)
  })

  it('il piano del mese: disponibile e resta', () => {
    const d = sample()
    const p = monthPlan(d, '2026-07', { incomeCategoryIds: ['stip'], today: '2026-07-06' })
    // il contenitore (telefonia) conta, l'app dentro no
    expect(p.subscriptions.map((c) => c.id)).toEqual(['c-tel'])
    expect(p.mandatoryTotal).toBe(60000 + 10000)
    expect(p.subscriptionsTotal).toBe(12000)
    expect(p.available).toBe(600000 - 70000 - 12000)
    // variabile: spesa 150 + pizzeria 80 − amico 30 + sconosciuto 40; i nonni (entrata non prevista) non contano
    expect(p.variableSpent).toBe(15000 + 8000 - 3000 + 4000)
    expect(p.remaining).toBe(p.available - p.variableSpent)
    expect(p.pace.daysLeft).toBe(26)
    expect(p.pace.lastWeek).toBe(24000)
  })

  it('zoom: gruppo → categoria → esercente → movimenti, al netto dei rimborsi', () => {
    const d = sample()
    const p = monthPlan(d, '2026-07', { incomeCategoryIds: ['stip'] })
    const tree = drilldown(d, p.variable)
    const cibo = tree.find((g) => g.label === 'Cibo')
    expect(cibo.total).toBe(15000 + 8000 - 3000)
    const rist = cibo.children.find((c) => c.label === 'Ristoranti')
    expect(rist.total).toBe(5000)
    expect(rist.children.map((m) => m.label).sort()).toEqual(['Amico demo', 'Pizzeria demo'])
    expect(tree.find((g) => g.label === 'Senza categoria').total).toBe(4000)
  })

  it('scadenze: rinnovo portato all\'anno successivo e data entro cui disdire', () => {
    const r = upcomingRenewals(sample(), '2026-07-06')
    expect(r).toHaveLength(1)
    expect(r[0].date).toBe('2026-11-20')
    expect(r[0].deadline).toBe('2026-10-21')
  })

  it('il file di configurazione carica voci ed entrate senza perdere le decisioni prese nell\'app', () => {
    const d = sample()
    d.commitments.find((c) => c.id === 'c-tel').decision = 'review'
    const file = {
      format: 'family-dragons/rules',
      version: 1,
      categories: d.categories,
      incomeCategoryIds: ['stip'],
      commitments: [{ id: 'c-tel', name: 'Telefonia', type: 'subscription', frequency: 'monthly' }]
    }
    const { data } = loadRules(d, file)
    expect(data.commitments.find((c) => c.id === 'c-tel').decision).toBe('review')
    expect(data.settings.incomeCategoryIds).toEqual(['stip'])
    expect(validateData(data)).toEqual([])
  })
})
