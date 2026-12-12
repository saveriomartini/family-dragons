// Dati per i grafici: funzioni pure sul pacchetto, senza ECharts (testate a parte).
// Importi in centesimi; i grafici li mostrano in CHF.

import { addMonths, daysInMonth } from './dates.js'
import { cascadeFor, monthFraction, mk, monthOfKey, planFor, subscriptionTree } from './view.js'

const spend = (m) => -m.importo // uscita positiva, rimborso negativo

function previousMonths(b, month, n = 6) {
  const seen = new Set(b.movimenti.map((m) => m.data.slice(0, 7)))
  return Array.from({ length: n }, (_, i) => addMonths(month, -(i + 1))).filter((m) => seen.has(m))
}

/**
 * Curva cumulata delle spese variabili nel mese: speso giorno per giorno, la curva di un
 * mese medio (6 mesi prima) e la retta del disponibile distribuito sui giorni.
 */
export function cumulativeMonth(b, month) {
  const days = daysInMonth(month)
  const isVar = (m) => m.natura === 'variabile'
  const byDay = (mm) => {
    const d = Array(days).fill(0)
    for (const m of b.movimenti) {
      if (!isVar(m) || m.data.slice(0, 7) !== mm) continue
      d[Math.min(Number(m.data.slice(8, 10)), days) - 1] += spend(m)
    }
    return d.map(((s) => (v) => (s += v))(0))
  }
  const last = b.meta.dati_al?.slice(0, 7) === month ? Number(b.meta.dati_al.slice(8, 10)) : days
  const actual = byDay(month).map((v, i) => (i < last ? v : null))
  const prev = previousMonths(b, month)
  const curves = prev.map(byDay)
  const average = Array.from({ length: days }, (_, i) =>
    curves.length ? Math.round(curves.reduce((s, c) => s + c[i], 0) / curves.length) : null)
  const plan = planFor(b, month)
  const budget = plan ? Array.from({ length: days }, (_, i) => Math.round((plan.disponibile * (i + 1)) / days)) : []
  return { days: Array.from({ length: days }, (_, i) => i + 1), actual, average, budget, lastDay: last, months: prev.length }
}

/**
 * Cascata come waterfall: entrate, poi ogni livello toglie il suo impegno, alla fine quello
 * che resta (negativo se le entrate non bastano). Le imposte (FC) sono a parte.
 */
export function waterfall(b, month) {
  const plan = planFor(b, month)
  const { levels, outside } = cascadeFor(b, month)
  if (!plan) return { steps: [], outside: null }
  const steps = [{ name: 'Entrate', base: 0, value: plan.entrate_usate, kind: 'entrate' }]
  let level = plan.entrate_usate
  for (const l of levels) {
    const after = level - l.impegno
    steps.push({ name: l.priorita, label: l.nome, base: Math.min(level, after), value: l.impegno, kind: l.coperto ? 'coperto' : 'scoperto', cross: after < 0 && level > 0 ? level : null })
    level = after
  }
  steps.push({ name: 'Resta', base: Math.min(0, level), value: Math.abs(level), kind: level >= 0 ? 'resta' : 'manca' })
  return { steps, outside: outside ? { impegno: outside.impegno, accantonabile: outside.accantonabile } : null }
}

/**
 * Bande per categoria (spese variabili): questo mese, e minimo, media, massimo dei 6 mesi
 * prima. Per il mese in corso la banda è riportata alla parte del mese già passata.
 */
export function categoryBands(b, month, { limit = 12 } = {}) {
  const cats = new Map(b.categorie.map((c) => [c.id, c]))
  const prev = previousMonths(b, month)
  const f = monthFraction(b, month)
  const sums = new Map() // categoria -> { cur, perMonth: Map }
  for (const m of b.movimenti) {
    if (m.natura !== 'variabile') continue
    const mm = m.data.slice(0, 7)
    if (mm !== month && !prev.includes(mm)) continue
    const key = m.categoria ?? 'da-categorizzare'
    if (!sums.has(key)) sums.set(key, { cur: 0, perMonth: new Map() })
    const s = sums.get(key)
    if (mm === month) s.cur += spend(m)
    else s.perMonth.set(mm, (s.perMonth.get(mm) ?? 0) + spend(m))
  }
  const rows = [...sums.entries()].map(([key, s]) => {
    const vals = prev.map((mm) => Math.round((s.perMonth.get(mm) ?? 0) * f))
    const mean = vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) / vals.length) : null
    return {
      key,
      name: cats.get(key)?.nome ?? 'Da categorizzare',
      current: s.cur,
      min: vals.length ? Math.min(...vals) : null,
      max: vals.length ? Math.max(...vals) : null,
      mean,
      high: mean != null && s.cur > Math.max(mean * 1.3, mean + 5000)
    }
  })
  return rows
    .filter((r) => r.current > 0 || (r.mean ?? 0) > 0)
    .sort((a, c) => Math.max(c.current, c.mean ?? 0) - Math.max(a.current, a.mean ?? 0))
    .slice(0, limit)
    .reverse() // ECharts disegna le categorie dal basso: la più grande in alto
}

/** Barre mensili: spese fisse, abbonamenti, variabili (reali, dai movimenti) ed entrate. */
export function monthlyTotals(b, n = 24) {
  const end = monthOfKey(b.meta.mese_corrente)
  const months = Array.from({ length: n }, (_, i) => addMonths(end, -(n - 1 - i)))
  const seen = new Set(b.movimenti.map((m) => m.data.slice(0, 7)))
  const first = months.findIndex((m) => seen.has(m))
  const list = first < 0 ? [] : months.slice(first)
  const idx = new Map(list.map((m, i) => [m, i]))
  const zero = () => list.map(() => 0)
  const out = { months: list, fisse: zero(), abbonamenti: zero(), variabili: zero(), entrate: zero() }
  const key = { obbligatoria: 'fisse', abbonamento: 'abbonamenti', variabile: 'variabili', entrata: 'entrate' }
  for (const m of b.movimenti) {
    const i = idx.get(m.data.slice(0, 7))
    const k = key[m.natura]
    if (i == null || !k) continue
    out[k][i] += k === 'entrate' ? m.importo : spend(m)
  }
  return out
}

/** Treemap degli abbonamenti (o delle spese fisse): costo annuo, con i figli dei contenitori. */
export function subscriptionsTreemap(b, type = 'abbonamento') {
  return subscriptionTree(b, { type }).map((v) => ({
    name: v.nome,
    value: v.children.length ? Math.max(v.costo_annuo, v.children.reduce((s, k) => s + k.costo_annuo, 0)) : v.costo_annuo,
    priorita: v.priorita,
    children: v.children.length ? v.children.map((k) => ({ name: k.nome, value: k.costo_annuo, priorita: k.priorita })) : undefined
  })).filter((n) => n.value > 0)
}

/** Saldo previsto del conto corrente a gradini: oggi, poi dopo ogni movimento atteso. */
export function balanceSteps(b) {
  const rows = [...b.calendario].sort((a, c) => (a.data_prevista < c.data_prevista ? -1 : 1))
  if (!rows.length) return []
  const start = { date: rows[0].saldo_al, value: rows[0].saldo_conto_corrente, label: 'Saldo attuale' }
  return [start, ...rows
    .filter((r) => r.saldo_previsto_dopo != null)
    .map((r) => ({ date: r.data_prevista, value: r.saldo_previsto_dopo, label: r.nome, tipo: r.tipo, importo: r.importo_previsto }))]
}

/** Albero dello zoom nel formato del treemap (solo valori positivi: i rimborsi netti si tolgono). */
export function treemapNodes(tree) {
  return tree.filter((n) => n.total > 0).map((n) => ({
    name: n.label,
    value: n.total,
    children: n.children.length ? treemapNodes(n.children) : undefined
  }))
}

export { mk }
