// Viste sul «pacchetto» esportato dalla pipeline (family-dragons-pipeline, `fd export`).
//
// La pipeline calcola già tutto (piano, cascata, quote delle voci, calendario): qui si
// filtra e si raggruppa per mostrarlo. Funzioni pure, testate con dati inventati.
//
// Pacchetto (importi in centesimi, date ISO):
//   meta        { schema, generato_il, dati_al, mese_corrente }
//   piano       [{ mese_key, entrate_previste, entrate_reali, entrate_usate, fisse, abbonamenti, disponibile, variabili, resta }]
//   cascata     [{ mese_key, priorita, ordine, nome, quota_voci, attese_variabili, speso_variabili, impegno, cumulato, coperto, scoperto, accantonabile }]
//   calendario  [{ mese_key, data_prevista, tipo, voce_id, nome, priorita, canale, importo_previsto, pagato, dal_conto_corrente, saldo_conto_corrente, saldo_al, saldo_previsto_dopo }]
//   voci        [{ id, nome, tipo, gruppo, frequenza, stato, decisione, canale, contenitore, priorita, flessibilita, quota_corrente, costo_annuo, pagato_12_mesi, ultimo_mese_pagato, nota, … }]
//   voci_mese   [{ voce_id, mese_key, quota_prevista, importo_effettivo, n_pagamenti }]
//   rinnovi     [{ voce, voce_nome, etichetta, data, preavviso_giorni, stato }]
//   movimenti   [{ id, data, conto, esercente, esercente_key, categoria, voce, importo, natura, priorita, in_sospeso }]
//   righe_fattura, categorie, conti, priorita, flessibilita

import { addMonths } from './dates.js'

export const BUNDLE_SCHEMA = 1
const REQUIRED = ['meta', 'piano', 'cascata', 'calendario', 'voci', 'voci_mese', 'rinnovi', 'movimenti', 'categorie', 'priorita']

export const mk = (month) => `${month}-01` // 'YYYY-MM' -> mese_key
export const monthOfKey = (key) => key.slice(0, 7)

export function validateBundle(b) {
  const errors = []
  if (!b || typeof b !== 'object') return ['Pacchetto vuoto']
  for (const k of REQUIRED) if (!(k in b)) errors.push(`Manca «${k}»`)
  if (b.meta && b.meta.schema !== BUNDLE_SCHEMA) errors.push(`Versione del pacchetto non supportata: ${b.meta.schema}`)
  for (const k of REQUIRED.filter((k) => k !== 'meta')) if (k in b && !Array.isArray(b[k])) errors.push(`«${k}» non è un elenco`)
  return errors
}

/** Mesi disponibili ('YYYY-MM'), dal più vecchio al più recente. */
export function months(b) {
  return b.piano.map((p) => monthOfKey(p.mese_key)).sort()
}

export function planFor(b, month) {
  return b.piano.find((p) => p.mese_key === mk(month)) ?? null
}

export function cascadeFor(b, month) {
  const rows = b.cascata.filter((c) => c.mese_key === mk(month)).sort((a, c) => a.ordine - c.ordine)
  return {
    levels: rows.filter((r) => r.priorita !== 'FC'),
    outside: rows.find((r) => r.priorita === 'FC') ?? null,
    firstUncovered: rows.find((r) => r.priorita !== 'FC' && !r.coperto) ?? null
  }
}

const inMonth = (month) => (d) => d.slice(0, 7) === month

/** Movimenti variabili del mese (spese non collegate a una voce ricorrente, rimborsi compresi). */
export function variableFor(b, month) {
  return b.movimenti.filter((m) => m.natura === 'variabile' && inMonth(month)(m.data))
}

/** Voci fisse del mese con la loro quota (contenitori esclusi), per tipo, dalla più grande. */
export function fixedFor(b, month) {
  const quotas = new Map(b.voci_mese.filter((v) => v.mese_key === mk(month)).map((v) => [v.voce_id, v]))
  const rows = b.voci
    .filter((v) => !v.contenitore)
    .map((v) => ({ ...v, quota: quotas.get(v.id)?.quota_prevista ?? 0, pagato: quotas.get(v.id)?.importo_effettivo ?? 0 }))
    .filter((v) => v.quota !== 0)
    .sort((a, c) => c.quota - a.quota)
  return {
    mandatory: rows.filter((v) => v.tipo === 'obbligatoria'),
    subscriptions: rows.filter((v) => v.tipo === 'abbonamento')
  }
}

/**
 * Albero di zoom: gruppo -> categoria -> esercente -> movimenti.
 * Importi netti in positivo per le uscite (i rimborsi riducono), dal più grande.
 */
export function drilldown(b, movements) {
  const cats = new Map(b.categorie.map((c) => [c.id, c]))
  const root = new Map()
  const node = (map, key, label) => {
    if (!map.has(key)) map.set(key, { key, label, total: 0, children: new Map(), items: [] })
    return map.get(key)
  }
  for (const m of movements) {
    const v = -m.importo
    const cat = cats.get(m.categoria)
    const g = node(root, cat?.gruppo ?? 'Senza categoria', cat?.gruppo ?? 'Senza categoria')
    const c = node(g.children, cat?.id ?? 'none', cat?.nome ?? 'Da categorizzare')
    const e = node(c.children, m.esercente_key || m.esercente || '—', m.esercente || '—')
    for (const n of [g, c, e]) n.total += v
    e.items.push(m)
  }
  const finish = (map) => [...map.values()]
    .map((n) => ({ ...n, children: finish(n.children), items: n.items.sort((a, c) => (a.data < c.data ? 1 : -1)) }))
    .sort((a, c) => c.total - a.total)
  return finish(root)
}

/** Ritmo del mese in corso: giorni rimasti e quanto si può spendere al giorno. */
export function pace(b, month, today) {
  if (month !== monthOfKey(b.meta.mese_corrente) || !today || today.slice(0, 7) !== month) return null
  const plan = planFor(b, month)
  if (!plan) return null
  const [y, m] = month.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const left = days - Number(today.slice(8, 10)) + 1
  return { daysLeft: left, perDay: left > 0 ? Math.round(plan.resta / left) : null }
}

/** Decisione effettiva di una voce: quella presa sul telefono e non ancora rientrata, o quella del pacchetto. */
export function decisionOf(voce, pending) {
  const p = pending?.[voce.id]
  return p ? p.decisione : voce.decisione ?? null
}

/**
 * Abbonamenti e spese fisse per la scheda Abbonamenti: voci attive non dentro un
 * contenitore, ognuna con i suoi figli (es. Swisscom -> Apple One, rate, Claude…).
 */
export function subscriptionTree(b, { type = 'abbonamento' } = {}) {
  const active = b.voci.filter((v) => v.stato !== 'terminata' && !(v.mese_fine && v.mese_fine < monthOfKey(b.meta.mese_corrente)))
  const children = (id) => active.filter((v) => v.contenitore === id).sort((a, c) => c.costo_annuo - a.costo_annuo)
  return active
    .filter((v) => !v.contenitore && v.tipo === type)
    .map((v) => ({ ...v, children: children(v.id) }))
    .sort((a, c) => c.costo_annuo - a.costo_annuo)
}

export function annualTotal(tree) {
  return tree.reduce((s, v) => s + v.costo_annuo, 0)
}

/**
 * Rinnovi nei prossimi `months` mesi con la data entro cui disdire (rinnovo − preavviso).
 * Le date passate avanzano di un anno.
 */
export function upcomingRenewals(b, today, monthsAhead = 12) {
  const limit = `${addMonths(today.slice(0, 7), monthsAhead)}${today.slice(7)}`
  const out = []
  for (const r of b.rinnovi) {
    if (r.stato === 'terminata') continue
    let date = r.data
    while (date < today) date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`
    if (date > limit) continue
    const deadline = r.preavviso_giorni != null
      ? new Date(Date.parse(date) - r.preavviso_giorni * 86400000).toISOString().slice(0, 10)
      : null
    out.push({ voce: r.voce, label: r.etichetta ?? r.voce_nome, date, deadline, noticeDays: r.preavviso_giorni ?? null })
  }
  return out.sort((a, c) => ((a.deadline ?? a.date) < (c.deadline ?? c.date) ? -1 : 1))
}

/** Calendario: righe ancora da pagare dal più vicino, più quelle già pagate del mese. */
export function calendar(b) {
  const rows = [...b.calendario].sort((a, c) => (a.data_prevista < c.data_prevista ? -1 : a.data_prevista > c.data_prevista ? 1 : 0))
  const first = rows[0]
  const at = first?.saldo_al ?? ''
  return {
    balance: first ? { amount: first.saldo_conto_corrente, at } : null,
    upcoming: rows.filter((r) => !r.pagato && r.data_prevista >= at),
    // attesi prima della data degli estratti ma non ancora visti (es. carta non ancora contabilizzata)
    missing: rows.filter((r) => !r.pagato && r.data_prevista < at),
    done: rows.filter((r) => r.pagato),
    lowest: rows.filter((r) => r.saldo_previsto_dopo != null)
      .reduce((m, r) => (m == null || r.saldo_previsto_dopo < m.saldo_previsto_dopo ? r : m), null)
  }
}

/** Movimenti di un periodo per l'esplorazione: ultimi `n` mesi fino a `month` compreso. */
export function periodMovements(b, month, n, { natura = null } = {}) {
  const from = addMonths(month, -(n - 1))
  // Uscite e rimborsi (le entrate non sono spese).
  return b.movimenti.filter((m) => {
    const mm = m.data.slice(0, 7)
    return mm >= from && mm <= month && m.natura !== 'entrata' && (!natura || m.natura === natura)
  })
}

/**
 * Dettaglio di un livello della cascata nel mese: le voci ricorrenti con quota e pagato,
 * e le spese variabili di quel livello (zoom per gruppo -> categoria -> esercente).
 * Un movimento senza priorità (es. senza categoria) conta nell'ultimo livello, P8.
 */
export function cascadeDetail(b, month, priorita) {
  const quotas = new Map(b.voci_mese.filter((v) => v.mese_key === mk(month)).map((v) => [v.voce_id, v]))
  const voci = b.voci
    .filter((v) => !v.contenitore && v.priorita === priorita)
    .map((v) => ({ ...v, quota: quotas.get(v.id)?.quota_prevista ?? 0, pagato: quotas.get(v.id)?.importo_effettivo ?? 0 }))
    .filter((v) => v.quota !== 0 || v.pagato !== 0)
    .sort((a, c) => c.quota - a.quota)
  const level = (m) => m.priorita ?? 'P8'
  const filter = (m) => m.natura === 'variabile' && level(m) === priorita
  const moves = variableFor(b, month).filter(filter)
  return { voci, variabili: comparedDrilldown(b, [month], filter).tree, nVariabili: moves.length }
}

// ------------------------------------------------------------------ confronti

const SOGLIA_PCT = 0.3 // +30% sulla media…
const SOGLIA_CHF = 5000 // …e almeno 50 CHF in più

function movesIn(b, months, filter) {
  const set = new Set(months)
  return b.movimenti.filter((m) => set.has(m.data.slice(0, 7)) && filter(m))
}

function totalsByPath(tree, prefix = '', out = new Map()) {
  for (const n of tree) {
    const path = `${prefix}${n.key}`
    out.set(path, n.total)
    totalsByPath(n.children, `${path}|`, out)
  }
  return out
}

/**
 * Quanto del mese è già passato: 1 per i mesi chiusi; per il mese dei dati più recenti
 * giorno dell'ultimo movimento / giorni del mese.
 */
export function monthFraction(b, month) {
  const last = b.meta.dati_al
  if (!last || last.slice(0, 7) !== month) return 1
  const [y, m] = month.split('-').map(Number)
  return Number(last.slice(8, 10)) / new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/**
 * Zoom (gruppo -> categoria -> esercente) dei mesi `months` con, per ogni nodo:
 *   media      = media mensile dei 6 mesi prima del periodo, moltiplicata per il numero di
 *                mesi del periodo (l'ultimo, se in corso, conta per la parte già passata);
 *   annoScorso = stesso periodo dell'anno prima, con la stessa proporzione (null se mancano dati);
 *   scarto, alto (sopra la media di almeno 30% e 50 CHF), nuovo (niente nei 6 mesi prima).
 * `filter` sceglie i movimenti (es. solo variabili, solo un livello della cascata).
 */
export function comparedDrilldown(b, months, filter = () => true) {
  const tree = drilldown(b, movesIn(b, months, filter))
  const seen = new Set(b.movimenti.map((m) => m.data.slice(0, 7)))
  const before = Array.from({ length: 6 }, (_, i) => addMonths(months[0], -(i + 1))).filter((m) => seen.has(m))
  const lastYear = months.map((m) => addMonths(m, -12))
  const hasLastYear = lastYear.every((m) => seen.has(m))
  const fraction = monthFraction(b, months[months.length - 1])
  // Le spese variabili si distribuiscono nel mese: per il mese in corso conta la parte già
  // passata. Le fisse e gli abbonamenti arrivano in un colpo solo: si confrontano col mese intero.
  const wVar = months.length - 1 + fraction
  const wFix = months.length
  const isVar = (m) => m.natura === 'variabile'
  const totals = (ms, pred) => totalsByPath(drilldown(b, movesIn(b, ms, (m) => filter(m) && pred(m))))
  const base = before.length ? [totals(before, isVar), totals(before, (m) => !isVar(m))] : null
  const ly = hasLastYear ? [totals(lastYear, isVar), totals(lastYear, (m) => !isVar(m))] : null

  const annotate = (nodes, prefix = '') => nodes.map((n) => {
    const path = `${prefix}${n.key}`
    const media = base
      ? Math.round(((base[0].get(path) ?? 0) * wVar + (base[1].get(path) ?? 0) * wFix) / before.length)
      : null
    const annoScorso = ly
      ? Math.round(((ly[0].get(path) ?? 0) * wVar + (ly[1].get(path) ?? 0) * wFix) / months.length)
      : null
    const scarto = media == null ? null : n.total - media
    return {
      ...n,
      media,
      annoScorso,
      scarto,
      alto: media != null && media > 0 && n.total >= media * (1 + SOGLIA_PCT) && scarto >= SOGLIA_CHF,
      nuovo: media === 0 && n.total >= SOGLIA_CHF,
      children: annotate(n.children, `${path}|`)
    }
  })
  return { tree: annotate(tree), fraction, before: before.length, hasLastYear }
}
