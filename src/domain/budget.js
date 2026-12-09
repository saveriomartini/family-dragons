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

/** Importo con segno nella valuta di base: positivo = entra, negativo = esce. */
function signed(t, amount) {
  return t.kind === 'income' ? amount : -amount
}

/**
 * Rapporto del mese.
 * - rows: una riga per categoria di spesa: budget, speso netto (i rimborsi lo riducono),
 *   rimanente, quota usata
 * - incomeRows: una riga per categoria di entrata, al netto
 * - uncategorized: uscite nette senza categoria
 * - income / expense: totali del mese (i giroconti sono esclusi: non sono né entrate né uscite)
 * - missingRates: valute per cui manca un tasso di cambio (quei movimenti non sono conteggiati)
 */
export function monthlyReport(data, month) {
  const accountsById = new Map(data.accounts.map((a) => [a.id, a]))
  const categoriesById = new Map(data.categories.map((c) => [c.id, c]))
  const net = new Map()
  const missingRates = new Set()
  let uncategorizedIn = 0
  let uncategorizedOut = 0

  for (const t of data.transactions) {
    if (monthOf(t.date) !== month || t.kind === 'transfer') continue
    const amount = toBase(data, t, accountsById)
    if (amount == null) {
      missingRates.add(accountsById.get(t.accountId).currency)
      continue
    }
    const value = signed(t, amount)
    if (t.categoryId == null || !categoriesById.has(t.categoryId)) {
      if (value > 0) uncategorizedIn += value
      else uncategorizedOut -= value
    } else {
      net.set(t.categoryId, (net.get(t.categoryId) ?? 0) + value)
    }
  }

  const rows = data.categories
    .filter((c) => c.kind === 'expense')
    .map((c) => {
      const budget = budgetFor(data, c.id, month)
      const spent = -(net.get(c.id) ?? 0) || 0
      return {
        categoryId: c.id,
        name: c.name,
        group: c.group ?? null,
        budget,
        spent,
        remaining: budget == null ? null : budget - spent,
        usage: budget ? spent / budget : null,
        over: budget != null && spent > budget
      }
    })

  const incomeRows = data.categories
    .filter((c) => c.kind === 'income')
    .map((c) => ({ categoryId: c.id, name: c.name, group: c.group ?? null, amount: net.get(c.id) ?? 0 }))

  const income = incomeRows.reduce((s, r) => s + r.amount, 0) + uncategorizedIn
  const expense = rows.reduce((s, r) => s + r.spent, 0) + uncategorizedOut
  const budgetTotal = rows.reduce((sum, r) => sum + (r.budget ?? 0), 0)

  return {
    month,
    currency: data.baseCurrency,
    rows,
    incomeRows,
    uncategorized: uncategorizedOut,
    uncategorizedIncome: uncategorizedIn,
    income,
    expense,
    net: income - expense,
    budgetTotal,
    missingRates: [...missingRates]
  }
}
