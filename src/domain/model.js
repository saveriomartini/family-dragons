// Modello dei dati: un unico documento JSON che contiene tutto il budget
// della famiglia. È ciò che il repository salva e che l'export cifra.
//
// FamilyData = {
//   schemaVersion: 1,
//   baseCurrency: 'CHF' | 'EUR',          // valuta in cui si leggono budget e totali
//   members:       [{ id, name }],
//   accounts:      [{ id, name, type, currency, ownerIds: [memberId], openingBalance,
//                     bankRef? }],                // IBAN o numero del conto carta, per l'import
//   categories:    [{ id, name, kind: 'expense' | 'income', group? }],
//   transactions:  [{ id, kind, date, accountId, amount, categoryId?, toAccountId?, toAmount?,
//                     note?, memberId?, recurringId?,
//                     externalId?, toExternalId?,  // chiavi della banca, per la deduplica
//                     merchant?, merchantKey?, bankKind?, description?, sector?, pending?,
//                     categorySource?: 'rule' | 'manual', transferType?: 'card-payment' }],
//   budgets:       [{ categoryId, month: 'YYYY-MM' | null, amount }],   // month null = ogni mese
//   recurring:     [{ id, label, kind, accountId, categoryId, amount, frequency: 'monthly' | 'yearly',
//                     dayOfMonth, monthOfYear?, startMonth, endMonth? }],
//   exchangeRates: [{ month: 'YYYY-MM', currency, rate }],              // 1 unità = rate in base
//   categoryRules: null | { merchantRules, signedRules, keywordRules, kindRules, sectorRules },
//   commitments?:  [Commitment],      // voci ricorrenti: vedi domain/commitments.js
//   settings?:     { incomeCategoryIds?: [id] }   // entrate che contano per il disponibile
// }
//
// Importi interi in centesimi e sempre positivi: il segno lo dà `kind`.
// Un conto cointestato ha più ownerIds.
//
// Categorie: un'entrata su una categoria di spesa è un rimborso (riduce lo speso),
// un'uscita su una categoria di entrata riduce quell'entrata. Per questo il tipo
// della categoria non deve coincidere con il tipo del movimento.
//
// Giroconti: un lato può essere null quando il conto dall'altra parte non è
// ancora stato importato (es. pagamento della carta prima dell'export della carta).
// Il giroconto resta comunque escluso da entrate e uscite.

import { isCurrency } from './money.js'
import { validateCommitments } from './commitments.js'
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
    exchangeRates: [],
    categoryRules: null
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

  if (data.categoryRules != null && typeof data.categoryRules !== 'object') errors.push('Regole di categoria non valide')
  if (data.commitments != null && !Array.isArray(data.commitments)) errors.push('Voci ricorrenti non valide')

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

  const checkCategory = (where, categoryId) => {
    if (categoryId == null) return
    if (!categories.has(categoryId)) errors.push(`${where}: categoria sconosciuta ${categoryId}`)
  }

  const externalIds = new Set()
  const checkExternal = (where, value) => {
    if (value == null) return
    if (typeof value !== 'string' || !value) errors.push(`${where}: chiave esterna non valida`)
    else if (externalIds.has(value)) errors.push(`${where}: chiave esterna duplicata ${value}`)
    externalIds.add(value)
  }

  const bankRefs = new Set()
  for (const a of data.accounts) {
    if (a.bankRef == null) continue
    if (bankRefs.has(a.bankRef)) errors.push(`Conto ${a.id}: riferimento bancario duplicato`)
    bankRefs.add(a.bankRef)
  }

  for (const t of data.transactions) {
    const where = `Movimento ${t.id}`
    if (!TRANSACTION_KINDS.includes(t.kind)) errors.push(`${where}: tipo non valido`)
    if (!isDay(t.date)) errors.push(`${where}: data non valida`)
    if (t.kind !== 'transfer' && !accounts.has(t.accountId)) errors.push(`${where}: conto sconosciuto`)
    if (!positiveCents(t.amount)) errors.push(`${where}: importo deve essere un intero positivo in centesimi`)
    if (t.memberId != null && !members.has(t.memberId)) errors.push(`${where}: membro sconosciuto`)
    checkExternal(where, t.externalId)
    checkExternal(where, t.toExternalId)
    if (t.kind === 'transfer') {
      if (t.accountId == null && t.toAccountId == null) errors.push(`${where}: giroconto senza conti`)
      if (t.accountId != null && !accounts.has(t.accountId)) errors.push(`${where}: conto sconosciuto`)
      if (t.toAccountId != null && !accounts.has(t.toAccountId)) errors.push(`${where}: conto di destinazione sconosciuto`)
      if (t.accountId != null && t.toAccountId === t.accountId) errors.push(`${where}: giroconto sullo stesso conto`)
      if (t.toAmount != null && !positiveCents(t.toAmount)) errors.push(`${where}: importo di destinazione non valido`)
      if (t.categoryId != null) errors.push(`${where}: un giroconto non ha categoria`)
    } else {
      checkCategory(where, t.categoryId)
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
    checkCategory(where, r.categoryId)
    if (!positiveCents(r.amount)) errors.push(`${where}: importo non valido`)
    if (!FREQUENCIES.includes(r.frequency)) errors.push(`${where}: frequenza non valida`)
    if (!(r.dayOfMonth >= 1 && r.dayOfMonth <= 31)) errors.push(`${where}: giorno del mese non valido`)
    if (r.frequency === 'yearly' && !(r.monthOfYear >= 1 && r.monthOfYear <= 12)) errors.push(`${where}: mese dell'anno non valido`)
    if (!isMonth(r.startMonth)) errors.push(`${where}: mese di inizio non valido`)
    if (r.endMonth != null && (!isMonth(r.endMonth) || r.endMonth < r.startMonth)) errors.push(`${where}: mese di fine non valido`)
  }

  errors.push(...validateCommitments(data.commitments, new Set(data.categories.map((c) => c.id))))
  for (const id of data.settings?.incomeCategoryIds ?? []) {
    if (!categories.has(id)) errors.push(`Impostazioni: categoria di entrata sconosciuta ${id}`)
  }

  for (const x of data.exchangeRates) {
    if (!isMonth(x.month) || !isCurrency(x.currency) || !(x.rate > 0)) errors.push(`Tasso di cambio non valido: ${JSON.stringify(x)}`)
  }

  return errors
}
