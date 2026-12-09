// Modello dei dati: un unico documento JSON che contiene tutto il budget
// della famiglia. È ciò che il repository salva e che l'export cifra.
//
// FamilyData = {
//   schemaVersion: 1,
//   baseCurrency: 'CHF' | 'EUR',          // valuta in cui si leggono budget e totali
//   members:       [{ id, name }],
//   accounts:      [{ id, name, type, currency, ownerIds: [memberId], openingBalance }],
//   categories:    [{ id, name, kind: 'expense' | 'income' }],
//   transactions:  [{ id, kind, date, accountId, amount, categoryId?, toAccountId?, toAmount?,
//                     note?, memberId?, recurringId? }],
//   budgets:       [{ categoryId, month: 'YYYY-MM' | null, amount }],   // month null = ogni mese
//   recurring:     [{ id, label, kind, accountId, categoryId, amount, frequency: 'monthly' | 'yearly',
//                     dayOfMonth, monthOfYear?, startMonth, endMonth? }],
//   exchangeRates: [{ month: 'YYYY-MM', currency, rate }]               // 1 unità = rate in base
// }
//
// Importi interi in centesimi e sempre positivi: il segno lo dà `kind`.
// Un conto cointestato ha più ownerIds.

import { isCurrency } from './money.js'
import { isDay, isMonth } from './dates.js'

export const SCHEMA_VERSION = 1
export const ACCOUNT_TYPES = ['current', 'savings', 'card', 'cash']
export const TRANSACTION_KINDS = ['expense', 'income', 'transfer']
export const FREQUENCIES = ['monthly', 'yearly']

export function emptyData(baseCurrency = 'CHF') {
  return {
    schemaVersion: SCHEMA_VERSION,
    baseCurrency,
    members: [],
    accounts: [],
    categories: [],
    transactions: [],
    budgets: [],
    recurring: [],
    exchangeRates: []
  }
}

export function newId(prefix = 'id') {
  return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 8)}`
}

const positiveCents = (v) => Number.isInteger(v) && v > 0

/**
 * Controlla coerenza e integrità referenziale. Restituisce un elenco di errori
 * leggibili (vuoto = dati validi). Da usare prima di accettare un import.
 */
export function validateData(data) {
  const errors = []
  if (!data || typeof data !== 'object') return ['Documento mancante o non valido']
  if (data.schemaVersion !== SCHEMA_VERSION) errors.push(`schemaVersion ${data.schemaVersion} non supportata`)
  if (!isCurrency(data.baseCurrency)) errors.push(`Valuta di base non supportata: ${data.baseCurrency}`)

  const lists = ['members', 'accounts', 'categories', 'transactions', 'budgets', 'recurring', 'exchangeRates']
  for (const key of lists) {
    if (!Array.isArray(data[key])) errors.push(`Elenco mancante: ${key}`)
  }
  if (errors.length) return errors

  const ids = (list) => new Set(list.map((x) => x.id))
  const members = ids(data.members)
  const accounts = ids(data.accounts)
  const categories = new Map(data.categories.map((c) => [c.id, c]))

  for (const key of ['members', 'accounts', 'categories', 'transactions', 'recurring']) {
    const seen = new Set()
    for (const item of data[key]) {
      if (!item.id) errors.push(`${key}: elemento senza id`)
      else if (seen.has(item.id)) errors.push(`${key}: id duplicato ${item.id}`)
      seen.add(item.id)
    }
  }

  for (const a of data.accounts) {
    if (!ACCOUNT_TYPES.includes(a.type)) errors.push(`Conto ${a.id}: tipo non valido`)
    if (!isCurrency(a.currency)) errors.push(`Conto ${a.id}: valuta non supportata`)
    if (!Number.isInteger(a.openingBalance)) errors.push(`Conto ${a.id}: saldo iniziale non intero`)
    if (!Array.isArray(a.ownerIds) || a.ownerIds.length === 0) errors.push(`Conto ${a.id}: nessun intestatario`)
    else for (const m of a.ownerIds) if (!members.has(m)) errors.push(`Conto ${a.id}: intestatario sconosciuto ${m}`)
  }

  for (const c of data.categories) {
    if (!['expense', 'income'].includes(c.kind)) errors.push(`Categoria ${c.id}: tipo non valido`)
  }

  const checkCategory = (where, categoryId, kind) => {
    if (categoryId == null) return
    const c = categories.get(categoryId)
    if (!c) errors.push(`${where}: categoria sconosciuta ${categoryId}`)
    else if (c.kind !== kind) errors.push(`${where}: categoria di tipo ${c.kind} su movimento ${kind}`)
  }

  for (const t of data.transactions) {
    const where = `Movimento ${t.id}`
    if (!TRANSACTION_KINDS.includes(t.kind)) errors.push(`${where}: tipo non valido`)
    if (!isDay(t.date)) errors.push(`${where}: data non valida`)
    if (!accounts.has(t.accountId)) errors.push(`${where}: conto sconosciuto`)
    if (!positiveCents(t.amount)) errors.push(`${where}: importo deve essere un intero positivo in centesimi`)
    if (t.memberId != null && !members.has(t.memberId)) errors.push(`${where}: membro sconosciuto`)
    if (t.kind === 'transfer') {
      if (!accounts.has(t.toAccountId)) errors.push(`${where}: conto di destinazione sconosciuto`)
      if (t.toAccountId === t.accountId) errors.push(`${where}: giroconto sullo stesso conto`)
      if (t.toAmount != null && !positiveCents(t.toAmount)) errors.push(`${where}: importo di destinazione non valido`)
      if (t.categoryId != null) errors.push(`${where}: un giroconto non ha categoria`)
    } else {
      checkCategory(where, t.categoryId, t.kind)
    }
  }

  for (const b of data.budgets) {
    if (!categories.has(b.categoryId)) errors.push(`Budget: categoria sconosciuta ${b.categoryId}`)
    if (b.month !== null && !isMonth(b.month)) errors.push(`Budget ${b.categoryId}: mese non valido`)
    if (!Number.isInteger(b.amount) || b.amount < 0) errors.push(`Budget ${b.categoryId}: importo non valido`)
  }

  for (const r of data.recurring) {
    const where = `Ricorrenza ${r.id}`
    if (!['expense', 'income'].includes(r.kind)) errors.push(`${where}: tipo non valido`)
    if (!accounts.has(r.accountId)) errors.push(`${where}: conto sconosciuto`)
    checkCategory(where, r.categoryId, r.kind)
    if (!positiveCents(r.amount)) errors.push(`${where}: importo non valido`)
    if (!FREQUENCIES.includes(r.frequency)) errors.push(`${where}: frequenza non valida`)
    if (!(r.dayOfMonth >= 1 && r.dayOfMonth <= 31)) errors.push(`${where}: giorno del mese non valido`)
    if (r.frequency === 'yearly' && !(r.monthOfYear >= 1 && r.monthOfYear <= 12)) errors.push(`${where}: mese dell'anno non valido`)
    if (!isMonth(r.startMonth)) errors.push(`${where}: mese di inizio non valido`)
    if (r.endMonth != null && (!isMonth(r.endMonth) || r.endMonth < r.startMonth)) errors.push(`${where}: mese di fine non valido`)
  }

  for (const x of data.exchangeRates) {
    if (!isMonth(x.month) || !isCurrency(x.currency) || !(x.rate > 0)) errors.push(`Tasso di cambio non valido: ${JSON.stringify(x)}`)
  }

  return errors
}
