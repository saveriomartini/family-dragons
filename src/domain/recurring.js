// Spese ed entrate ricorrenti (affitto, assicurazioni, abbonamenti, stipendio).

import { dayInMonth } from './dates.js'

/** Data in cui la ricorrenza cade nel mese, o null se in quel mese non cade. */
export function occurrenceIn(recurring, month) {
  if (month < recurring.startMonth) return null
  if (recurring.endMonth != null && month > recurring.endMonth) return null
  if (recurring.frequency === 'yearly') {
    const mon = Number(month.slice(5, 7))
    if (mon !== recurring.monthOfYear) return null
  }
  return dayInMonth(month, recurring.dayOfMonth)
}

/**
 * Ricorrenze attese nel mese, con lo stato: già registrata (esiste un movimento
 * con lo stesso recurringId in quel mese) oppure ancora da registrare.
 */
export function recurringForMonth(data, month) {
  return data.recurring
    .map((r) => ({ r, date: occurrenceIn(r, month) }))
    .filter(({ date }) => date != null)
    .map(({ r, date }) => {
      const match = data.transactions.find((t) => t.recurringId === r.id && t.date.startsWith(month))
      return { recurringId: r.id, label: r.label, date, amount: r.amount, kind: r.kind, transactionId: match?.id ?? null }
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1))
}

/** Movimento pronto da registrare a partire da una ricorrenza (l'utente può modificare l'importo). */
export function transactionFromRecurring(r, month, id) {
  return {
    id,
    kind: r.kind,
    date: occurrenceIn(r, month),
    accountId: r.accountId,
    amount: r.amount,
    categoryId: r.categoryId,
    note: r.label,
    recurringId: r.id
  }
}
