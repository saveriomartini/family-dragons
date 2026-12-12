import { describe, expect, it } from 'vitest'
import { demoBundle } from '../src/data/demo.js'
import {
  annualTotal, calendar, cascadeDetail, cascadeFor, comparedDrilldown, monthFraction, decisionOf, drilldown, fixedFor, months, pace, periodMovements,
  planFor, subscriptionTree, upcomingRenewals, validateBundle, variableFor
} from '../src/domain/view.js'

const TODAY = '2026-12-12'
const b = demoBundle(TODAY)

describe('pacchetto', () => {
  it('il pacchetto di esempio è valido', () => {
    expect(validateBundle(b)).toEqual([])
    expect(validateBundle({ meta: { schema: 99 } })).toContain('Versione del pacchetto non supportata: 99')
  })

  it('mesi e piano', () => {
    expect(months(b)).toEqual(['2026-10', '2026-11', '2026-12'])
    const p = planFor(b, '2026-11')
    expect(p.disponibile).toBe(p.entrate_usate - p.fisse - p.abbonamenti)
    expect(p.resta).toBe(p.disponibile - p.variabili)
    expect(planFor(b, '2020-01')).toBeNull()
  })
})

describe('cascata', () => {
  it('livelli in ordine, FC a parte', () => {
    const c = cascadeFor(b, '2026-11')
    expect(c.levels.map((l) => l.priorita)).toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'])
    expect(c.outside.priorita).toBe('FC')
    expect(c.firstUncovered).toBeNull()
  })

  it('primo livello scoperto', () => {
    const tight = structuredClone(b)
    for (const r of tight.cascata) if (r.mese_key === '2026-11-01' && r.ordine >= 6 && r.priorita !== 'FC') r.coperto = false
    expect(cascadeFor(tight, '2026-11').firstUncovered.priorita).toBe('P6')
  })
})

describe('spese del mese', () => {
  it('variabili e zoom netto dei rimborsi', () => {
    const v = variableFor(b, '2026-11')
    expect(v.every((m) => m.natura === 'variabile' && m.data.startsWith('2026-11'))).toBe(true)
    const tree = drilldown(b, v)
    const cibo = tree.find((g) => g.label === 'Cibo')
    const spesa = cibo.children.find((c) => c.key === 'spesa')
    expect(spesa.total).toBe(8450 + 6120 + 1280 - 1250)
    expect(tree.reduce((s, g) => s + g.total, 0)).toBe(planFor(b, '2026-11').variabili)
    expect(tree[0].total).toBeGreaterThanOrEqual(tree[tree.length - 1].total)
  })

  it('voci fisse del mese senza i contenitori', () => {
    const f = fixedFor(b, '2026-11')
    expect(f.mandatory.map((v) => v.id)).toEqual(['mutuo', 'cassa-malati'])
    expect(f.subscriptions.map((v) => v.id)).toEqual(['telecom', 'video', 'musica'])
  })

  it('ritmo solo per il mese in corso', () => {
    expect(pace(b, '2026-12', TODAY)).toMatchObject({ daysLeft: 20 })
    expect(pace(b, '2026-11', TODAY)).toBeNull()
  })

  it('periodo per esplorare: niente entrate', () => {
    const all = periodMovements(b, '2026-12', 3)
    expect(all.some((m) => m.natura === 'entrata')).toBe(false)
    expect(periodMovements(b, '2026-12', 1, { natura: 'obbligatoria' }).every((m) => m.natura === 'obbligatoria')).toBe(true)
  })
})

describe('abbonamenti e scadenze', () => {
  it('albero con i figli dentro il contenitore', () => {
    const t = subscriptionTree(b)
    const telecom = t.find((v) => v.id === 'telecom')
    expect(telecom.children.map((v) => v.id)).toEqual(['telecom-tv'])
    expect(t.some((v) => v.id === 'telecom-tv')).toBe(false)
    expect(annualTotal(t)).toBe((15000 + 1300 + 1900) * 12)
  })

  it('decisione: quella in attesa vince su quella del pacchetto', () => {
    const musica = b.voci.find((v) => v.id === 'musica')
    expect(decisionOf(musica, {})).toBe('da valutare')
    expect(decisionOf(musica, { musica: { decisione: 'da disdire' } })).toBe('da disdire')
    expect(decisionOf(musica, { musica: { decisione: null } })).toBeNull()
  })

  it('rinnovi con data entro cui disdire', () => {
    const [r] = upcomingRenewals(b, TODAY)
    expect(r.date).toBe('2027-01-15')
    expect(r.deadline).toBe('2026-12-16')
    const past = structuredClone(b)
    past.rinnovi[0].data = '2025-03-01'
    expect(upcomingRenewals(past, TODAY)[0].date).toBe('2027-03-01')
  })
})

describe('calendario', () => {
  it('saldo, prossimi addebiti e punto più basso', () => {
    const c = calendar(b)
    expect(c.balance.amount).toBe(245000)
    expect(c.upcoming.every((r) => !r.pagato && r.data_prevista >= c.balance.at)).toBe(true)
    expect(c.missing.every((r) => r.data_prevista < c.balance.at)).toBe(true)
    expect(c.lowest.saldo_previsto_dopo).toBe(Math.min(...c.upcoming.map((r) => r.saldo_previsto_dopo)))
  })
})

describe('dettaglio della cascata', () => {
  it('voci e spese variabili di un livello', () => {
    const p0 = cascadeDetail(b, '2026-11', 'P0')
    expect(p0.voci.map((v) => v.id)).toEqual(['mutuo'])
    expect(p0.nVariabili).toBe(0)
    const p6 = cascadeDetail(b, '2026-11', 'P6')
    expect(p6.voci).toEqual([])
    expect(p6.variabili.reduce((s, g) => s + g.total, 0)).toBe(8450 + 6120 + 1280 - 1250)
  })

  it('un movimento senza priorità conta in P8', () => {
    const x = structuredClone(b)
    x.movimenti.push({ id: 'senza', data: '2026-11-20', conto: 'comune', esercente: 'NUOVO NEGOZIO', esercente_key: 'NUOVO NEGOZIO', categoria: null, voce: null, importo: -5000, natura: 'variabile', priorita: null, in_sospeso: false })
    const p8 = cascadeDetail(x, '2026-11', 'P8')
    expect(p8.variabili.find((g) => g.label === 'Senza categoria').total).toBe(5000)
  })
})

describe('confronto con la media', () => {
  const mov = (id, data, esercente, categoria, importo) => ({
    id, data, conto: 'c', esercente, esercente_key: esercente, categoria, voce: null, importo,
    natura: 'variabile', priorita: 'P8', in_sospeso: false
  })
  const base = {
    ...demoBundle(TODAY),
    meta: { schema: 1, dati_al: '2026-12-15', mese_corrente: '2026-12-01' },
    movimenti: [
      // 6 mesi prima di novembre: 100 CHF al mese di ristoranti
      ...['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'].map((m, i) => mov(`r${i}`, `${m}-10`, 'PIZZERIA', 'ristoranti', -10000)),
      mov('ly', '2025-11-10', 'PIZZERIA', 'ristoranti', -8000),
      mov('n1', '2026-11-05', 'PIZZERIA', 'ristoranti', -15000),
      mov('n2', '2026-11-20', 'NEGOZIO NUOVO', 'abbigliamento', -6000),
      mov('d1', '2026-12-03', 'PIZZERIA', 'ristoranti', -5000)
    ]
  }
  const find = (tree, label) => tree.flatMap((g) => [g, ...g.children]).find((n) => n.label === label)

  it('mese chiuso: media dei 6 mesi prima, anno scorso, sopra la media e nuovo', () => {
    const { tree, before, fraction } = comparedDrilldown(base, ['2026-11'], (m) => m.natura === 'variabile')
    expect([before, fraction]).toEqual([6, 1])
    const r = find(tree, 'Ristoranti e bar')
    expect(r).toMatchObject({ total: 15000, media: 10000, scarto: 5000, alto: true, nuovo: false })
    expect(find(tree, 'Abbigliamento e scarpe')).toMatchObject({ media: 0, nuovo: true })
    expect(monthFraction(base, '2026-11')).toBe(1)
  })

  it('mese in corso: la media è riportata alla parte del mese già passata', () => {
    const f = monthFraction(base, '2026-12')
    expect(f).toBeCloseTo(15 / 31)
    const r = find(comparedDrilldown(base, ['2026-12']).tree, 'Ristoranti e bar')
    // 6 mesi prima di dicembre: giu–ott 100 al mese + nov 150 = 650 / 6
    expect(r.media).toBe(Math.round((65000 / 6) * f))
    expect(r.alto).toBe(false)
  })

  it('anno scorso solo se ci sono i dati', () => {
    expect(find(comparedDrilldown(base, ['2026-11']).tree, 'Ristoranti e bar').annoScorso).toBe(8000)
    expect(find(comparedDrilldown(base, ['2026-12']).tree, 'Ristoranti e bar').annoScorso).toBeNull()
  })
})

describe('confronto: fisse senza proporzione', () => {
  it('una spesa fissa del mese in corso si confronta con il mese intero', () => {
    const m = (id, data, importo, natura) => ({ id, data, conto: 'c', esercente: 'CASSA', esercente_key: 'CASSA', categoria: 'cassa-malati', voce: 'x', importo, natura, priorita: 'P1', in_sospeso: false })
    const x = {
      ...demoBundle(TODAY),
      meta: { schema: 1, dati_al: '2026-12-10', mese_corrente: '2026-12-01' },
      movimenti: [
        ...['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((mm, i) => m(`f${i}`, `${mm}-07`, -150000, 'obbligatoria')),
        m('d', '2026-12-07', -155000, 'obbligatoria')
      ]
    }
    const [g] = comparedDrilldown(x, ['2026-12']).tree
    expect(g.media).toBe(150000)
    expect(g.alto).toBe(false)
  })
})
