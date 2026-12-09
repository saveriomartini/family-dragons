// Budget mensile: confronto tra budget e speso per categoria,
// tutto convertito nella valuta di base della famiglia.

import { convert, rateFor } from './money.js'
import { monthOf } from './dates.js'

/** Budget di una categoria per un mese: quello del mese vince su quello standard (month null). */
export function budgetFor(data, categoryId, month) {
  const specific = data.budgets.find((b) => b.categoryId === categoryId && b.month === month)
  if (specific) return specific.amount
  const standard = data.budgets.find((b) => b.categoryId === categoryId && b.month === null)
  return standard ? standard.amount : null
}

/** Importo di un movimento nella valuta di base, o null se manca il tasso di cambio. */
export function toBase(data, t, accountsById) {
  const account = accountsById.get(t.accountId)
  const rate = rateFor(account.currency, monthOf(t.date), data.baseCurrency, data.exchangeRates)
  return rate == null ? null : convert(t.amount, rate)
}

/**
 * Rapporto del mese.
 * - rows: una riga per categoria di spesa, con budget, speso, rimanente, quota usata
 * - uncategorized: spese senza categoria
 * - income / expense: totali del mese (i giroconti sono esclusi: non sono né entrate né uscite)
 * - missingRates: valute per cui manca un tasso di cambio (quei movimenti non sono conteggiati)
 */
export function monthlyReport(data, month) {
  const accountsById = new Map(data.accounts.map((a) => [a.id, a]))
  const spent = new Map()
  const missingRates = new Set()
  let income = 0
  let expense = 0
  let uncategorized = 0

  for (const t of data.transactions) {
    if (monthOf(t.date) !== month || t.kind === 'transfer') continue
    const amount = toBase(data, t, accountsById)
    if (amount == null) {
      missingRates.add(accountsById.get(t.accountId).currency)
      continue
    }
    if (t.kind === 'income') {
      income += amount
    } else {
      expense += amount
      if (t.categoryId == null) uncategorized += amount
      else spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + amount)
    }
  }

  const rows = data.categories
    .filter((c) => c.kind === 'expense')
    .map((c) => {
      const budget = budgetFor(data, c.id, month)
      const s = spent.get(c.id) ?? 0
      return {
        categoryId: c.id,
        name: c.name,
        budget,
        spent: s,
        remaining: budget == null ? null : budget - s,
        usage: budget ? s / budget : null,
        over: budget != null && s > budget
      }
    })

  const budgetTotal = rows.reduce((sum, r) => sum + (r.budget ?? 0), 0)

  return {
    month,
    currency: data.baseCurrency,
    rows,
    uncategorized,
    income,
    expense,
    net: income - expense,
    budgetTotal,
    missingRates: [...missingRates]
  }
}
