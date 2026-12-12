import { describe, expect, it } from 'vitest'
import { demoBundle } from '../src/data/demo.js'
import { balanceSteps, categoryBands, cumulativeMonth, monthlyTotals, subscriptionsTreemap, treemapNodes, waterfall } from '../src/domain/charts.js'
import { drilldown, planFor, variableFor } from '../src/domain/view.js'

const TODAY = '2026-12-12'
const b = demoBundle(TODAY)

describe('dati dei grafici', () => {
  it('curva cumulata: arriva alle spese variabili del mese chiuso, si ferma al giorno dei dati', () => {
    const c = cumulativeMonth(b, '2026-11')
    expect(c.days.length).toBe(30)
    expect(c.actual.at(-1)).toBe(planFor(b, '2026-11').variabili)
    expect(c.budget.at(-1)).toBe(planFor(b, '2026-11').disponibile)
    const cur = cumulativeMonth(b, '2026-12')
    expect(cur.lastDay).toBe(12)
    expect(cur.actual[11]).not.toBeNull()
    expect(cur.actual[12]).toBeNull()
  })

  it('waterfall: entrate meno i livelli = resta', () => {
    const { steps } = waterfall(b, '2026-11')
    expect(steps[0]).toMatchObject({ name: 'Entrate', base: 0 })
    const used = steps.slice(1, -1).reduce((s, x) => s + x.value, 0)
    const last = steps.at(-1)
    expect(last.name).toBe('Resta')
    expect((last.kind === 'resta' ? 1 : -1) * last.value).toBe(steps[0].value - used)
  })

  it('bande per categoria: questo mese, min, media, max', () => {
    const rows = categoryBands(b, '2026-12')
    const spesa = rows.find((r) => r.key === 'spesa')
    expect(spesa.min).toBeLessThanOrEqual(spesa.mean)
    expect(spesa.mean).toBeLessThanOrEqual(spesa.max)
    expect(rows.at(-1).current >= rows[0].current || rows.at(-1).mean >= rows[0].mean).toBe(true)
  })

  it('barre mensili dai movimenti reali', () => {
    const t = monthlyTotals(b)
    expect(t.months).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(t.variabili[1]).toBe(planFor(b, '2026-11').variabili)
    expect(t.entrate[1]).toBe(980000)
  })

  it('treemap e saldo', () => {
    const tm = subscriptionsTreemap(b)
    expect(tm.find((n) => n.name === 'Telecom Esempio').children.map((c) => c.name)).toEqual(['Televisore a rate'])
    const nodes = treemapNodes(drilldown(b, variableFor(b, '2026-11')))
    expect(nodes.every((n) => n.value > 0)).toBe(true)
    const steps = balanceSteps(b)
    expect(steps[0]).toMatchObject({ value: 245000, label: 'Saldo attuale' })
  })
})
