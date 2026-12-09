// Voci ricorrenti: spese fisse obbligatorie e abbonamenti.
//
// Commitment = {
//   id, name,
//   type: 'mandatory' | 'subscription',
//   group?,                          // es. 'Casa', 'Famiglia' (per raggruppare)
//   match?: { merchant?: [{ contains, word?, textContains? }], categoryIds?: [id] },
//   frequency: 'monthly' | 'quarterly' | 'yearly' | 'irregular',
//   amount?,                         // centesimi per scadenza; se manca si usa lo storico
//   startMonth?, endMonth?,          // 'YYYY-MM': fuori da questo intervallo non conta
//   status?: 'active' | 'trial' | 'ended',
//   decision?: 'keep' | 'review' | 'cancel' | null,
//   paidVia?,                        // es. 'Carta Valentina', 'Swisscom (App Store)'
//   containerId?,                    // pagato dentro un'altra voce (es. Claude dentro Swisscom)
//   renewals?: [{ label?, date: 'YYYY-MM-DD', noticeDays? }],
//   note?
// }
//
// Una voce dentro un contenitore non si somma una seconda volta: il suo costo è già
// compreso nell'addebito del contenitore. Le voci servono per due cose:
// 1. la quota mensile delle spese fisse (le trimestrali e annuali contano 1/3 e 1/12);
// 2. separare i movimenti fissi da quelli variabili.

import { addMonths, monthOf } from './dates.js'
import { matches } from './rules.js'

const FACTOR = { monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, irregular: 1 }

export function isActiveIn(c, month) {
  if (c.status === 'ended' && !c.endMonth) return false
  if (c.startMonth && month < c.startMonth) return false
  if (c.endMonth && month > c.endMonth) return false
  return true
}

/** Il movimento (un'uscita) appartiene alla voce? */
export function linksTo(c, t) {
  if (t.kind !== 'expense' || !c.match) return false
  if (c.match.categoryIds?.includes(t.categoryId)) return true
  const key = t.merchantKey ?? ''
  return (c.match.merchant ?? []).some((r) => matches(r, key, t.description ?? ''))
}

/** Per ogni movimento d'uscita, la prima voce (fuori dai contenitori) a cui appartiene. */
export function linkIndex(data) {
  const index = new Map()
  const list = (data.commitments ?? []).filter((c) => !c.containerId)
  for (const t of data.transactions) {
    if (t.kind !== 'expense') continue
    const c = list.find((x) => linksTo(x, t))
    if (c) index.set(t.id, c.id)
  }
  return index
}

/** Quota mensile in centesimi di una voce nel mese. */
export function monthlyQuota(data, c, month, index = linkIndex(data)) {
  if (!isActiveIn(c, month)) return 0
  if (c.amount != null) return Math.round(c.amount * FACTOR[c.frequency ?? 'monthly'])
  // Dallo storico, ultimi 12 mesi completi prima del mese:
  // - mensili: mediana dei mesi pagati più recenti;
  // - annuali: solo l'ultimo rinnovo, diviso 12 (due rinnovi nella stessa finestra non si sommano);
  // - trimestrali e irregolari: totale della finestra diviso 12.
  const from = addMonths(month, -12)
  const linked = data.transactions.filter((t) => index.get(t.id) === c.id)
  const window = linked.filter((t) => monthOf(t.date) >= from && monthOf(t.date) < month)
  if (!window.length) return 0
  if (c.frequency === 'monthly') {
    // Mediana degli ultimi 6 mesi con pagamenti: un abbonamento appena iniziato vale già
    // il suo prezzo pieno, e un addebito straordinario non sposta la quota.
    const perMonth = new Map()
    for (const t of window) perMonth.set(monthOf(t.date), (perMonth.get(monthOf(t.date)) ?? 0) + t.amount)
    const recent = [...perMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6).map(([, v]) => v).sort((a, b) => a - b)
    const mid = Math.floor(recent.length / 2)
    return recent.length % 2 ? recent[mid] : Math.round((recent[mid - 1] + recent[mid]) / 2)
  }
  if (c.frequency === 'yearly') {
    const last = window.reduce((m, t) => (t.date > m ? t.date : m), window[0].date)
    const recent = window.filter((t) => Date.parse(last) - Date.parse(t.date) <= 31 * 86400000)
    return Math.round(recent.reduce((s, t) => s + t.amount, 0) / 12)
  }
  return Math.round(window.reduce((s, t) => s + t.amount, 0) / 12)
}

/** Costo annuo stimato (12 × quota del mese). */
export function annualCost(data, c, month, index) {
  return monthlyQuota(data, c, month, index) * 12
}

/** Data dell'ultimo pagamento collegato, o null. */
export function lastPayment(data, c, index = linkIndex(data)) {
  let last = null
  for (const t of data.transactions) if (index.get(t.id) === c.id && (!last || t.date > last.date)) last = t
  return last
}

/**
 * Entrate previste del mese: media delle entrate delle categorie indicate negli ultimi
 * 6 mesi completi. Se nel mese è già entrato di più, vale l'entrata reale.
 */
export function incomeForMonth(data, month, incomeCategoryIds) {
  const ids = new Set(incomeCategoryIds ?? data.categories.filter((c) => c.kind === 'income').map((c) => c.id))
  const net = (m) => data.transactions
    .filter((t) => t.kind !== 'transfer' && ids.has(t.categoryId) && monthOf(t.date) === m)
    .reduce((s, t) => s + (t.kind === 'income' ? t.amount : -t.amount), 0)
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, -(i + 1)))
  const expected = Math.round(months.reduce((s, m) => s + net(m), 0) / 6)
  const actual = net(month)
  return { expected, actual, used: Math.max(expected, actual) }
}

/**
 * Il cuore della schermata «Questo mese».
 * Disponibile = entrate − quote delle spese fisse obbligatorie − quote degli abbonamenti.
 * Resta = disponibile − spese variabili del mese (uscite non collegate a nessuna voce,
 * al netto dei rimborsi, giroconti esclusi).
 */
export function monthPlan(data, month, { incomeCategoryIds, today = null } = {}) {
  const index = linkIndex(data)
  const commitments = data.commitments ?? []
  const counted = commitments.filter((c) => !c.containerId)
  const quota = (c) => monthlyQuota(data, c, month, index)
  const mandatory = counted.filter((c) => c.type === 'mandatory').map((c) => ({ ...c, quota: quota(c) })).filter((c) => c.quota)
  const subscriptions = counted.filter((c) => c.type === 'subscription').map((c) => ({ ...c, quota: quota(c) })).filter((c) => c.quota)
  const sum = (l) => l.reduce((s, c) => s + c.quota, 0)

  const income = incomeForMonth(data, month, incomeCategoryIds)
  // Variabili: movimenti su categorie di spesa (o senza categoria, se uscite) non collegati
  // a una voce ricorrente. Le entrate non previste (regali, rimborsi spese…) non aumentano
  // il disponibile: restano fuori dal conto.
  const incomeCats = new Set(data.categories.filter((c) => c.kind === 'income').map((c) => c.id))
  const variable = data.transactions.filter((t) =>
    t.kind !== 'transfer' && monthOf(t.date) === month && !index.has(t.id) && !incomeCats.has(t.categoryId) &&
    !(t.kind === 'income' && t.categoryId == null)
  )
  const variableSpent = variable.reduce((s, t) => s + (t.kind === 'expense' ? t.amount : -t.amount), 0)

  const mandatoryTotal = sum(mandatory)
  const subscriptionsTotal = sum(subscriptions)
  const available = income.used - mandatoryTotal - subscriptionsTotal
  const remaining = available - variableSpent

  // Ritmo: solo per il mese in corso (o il mese dell'ultimo import).
  let pace = null
  if (today && monthOf(today) === month) {
    const [y, m] = month.split('-').map(Number)
    const days = new Date(y, m, 0).getDate()
    const day = Number(today.slice(8, 10))
    const left = days - day + 1
    const weekAgo = new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)
    const lastWeek = variable.filter((t) => t.date >= weekAgo && t.date <= today)
      .reduce((s, t) => s + (t.kind === 'expense' ? t.amount : -t.amount), 0)
    pace = {
      daysLeft: left,
      perDay: left > 0 ? Math.round(remaining / left) : null,
      lastWeek,
      weeklyTarget: Math.round((available / days) * 7)
    }
  }

  return {
    month,
    income,
    mandatory: mandatory.sort((a, b) => b.quota - a.quota),
    subscriptions: subscriptions.sort((a, b) => b.quota - a.quota),
    mandatoryTotal,
    subscriptionsTotal,
    available,
    variable,
    variableSpent,
    remaining,
    pace
  }
}

/**
 * Albero di zoom delle spese variabili: gruppo → categoria → esercente → movimenti.
 * Importi netti (i rimborsi riducono), ordinati dal più grande.
 */
export function drilldown(data, transactions) {
  const cats = new Map(data.categories.map((c) => [c.id, c]))
  const root = new Map()
  const node = (map, key, label) => {
    if (!map.has(key)) map.set(key, { key, label, total: 0, children: new Map(), items: [] })
    return map.get(key)
  }
  for (const t of transactions) {
    const v = t.kind === 'expense' ? t.amount : -t.amount
    const cat = cats.get(t.categoryId)
    const g = node(root, cat?.group ?? 'Senza categoria', cat?.group ?? 'Senza categoria')
    const c = node(g.children, cat?.id ?? 'none', cat?.name ?? 'Da categorizzare')
    const merchant = t.merchant || t.note || '—'
    const m = node(c.children, t.merchantKey || merchant, merchant)
    for (const n of [g, c, m]) n.total += v
    m.items.push(t)
  }
  const finish = (map) => [...map.values()]
    .map((n) => ({ ...n, children: finish(n.children), items: n.items.sort((a, b) => (a.date < b.date ? 1 : -1)) }))
    .sort((a, b) => b.total - a.total)
  return finish(root)
}

/**
 * Scadenze: rinnovi delle voci attive nei prossimi `months` mesi, con la data entro cui
 * disdire (rinnovo − preavviso). Le date passate avanzano di un anno.
 */
export function upcomingRenewals(data, today, months = 12) {
  const limit = new Date(Date.parse(today))
  limit.setMonth(limit.getMonth() + months)
  const out = []
  for (const c of data.commitments ?? []) {
    if (c.status === 'ended') continue
    for (const r of c.renewals ?? []) {
      let date = r.date
      while (date < today) date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`
      if (Date.parse(date) > limit.getTime()) continue
      const deadline = r.noticeDays != null ? new Date(Date.parse(date) - r.noticeDays * 86400000).toISOString().slice(0, 10) : null
      out.push({ commitment: c, label: r.label ?? c.name, date, deadline, noticeDays: r.noticeDays ?? null })
    }
  }
  return out.sort((a, b) => ((a.deadline ?? a.date) < (b.deadline ?? b.date) ? -1 : 1))
}

export function validateCommitments(list, categoryIds = null) {
  const errors = []
  const ids = new Set()
  for (const c of list ?? []) {
    const where = `Voce ${c.id ?? '?'}`
    if (!c.id || !c.name) errors.push(`${where}: id e nome obbligatori`)
    if (ids.has(c.id)) errors.push(`${where}: id duplicato`)
    ids.add(c.id)
    if (!['mandatory', 'subscription'].includes(c.type)) errors.push(`${where}: tipo non valido`)
    if (c.frequency && !(c.frequency in FACTOR)) errors.push(`${where}: frequenza non valida`)
    if (c.amount != null && !(Number.isInteger(c.amount) && c.amount >= 0)) errors.push(`${where}: importo non valido`)
    if (categoryIds) for (const id of c.match?.categoryIds ?? []) if (!categoryIds.has(id)) errors.push(`${where}: categoria sconosciuta ${id}`)
  }
  for (const c of list ?? []) if (c.containerId && !ids.has(c.containerId)) errors.push(`Voce ${c.id}: contenitore sconosciuto`)
  return errors
}
