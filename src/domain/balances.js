// Saldi dei conti, nella valuta del conto.

/** Effetto di un movimento sul saldo di un conto (centesimi con segno). */
export function effectOn(accountId, t) {
  if (t.kind === 'income') return t.accountId === accountId ? t.amount : 0
  if (t.kind === 'expense') return t.accountId === accountId ? -t.amount : 0
  if (t.kind === 'transfer') {
    let delta = 0
    if (t.accountId === accountId) delta -= t.amount
    if (t.toAccountId === accountId) delta += t.toAmount ?? t.amount
    return delta
  }
  return 0
}

/** Saldo di un conto alla fine del giorno `upTo` incluso (tutti i movimenti se omesso). */
export function accountBalance(data, accountId, upTo = null) {
  const account = data.accounts.find((a) => a.id === accountId)
  if (!account) throw new Error(`Conto sconosciuto: ${accountId}`)
  return data.transactions
    .filter((t) => upTo == null || t.date <= upTo)
    .reduce((sum, t) => sum + effectOn(accountId, t), account.openingBalance)
}

export function allBalances(data, upTo = null) {
  return data.accounts.map((a) => ({
    accountId: a.id,
    name: a.name,
    currency: a.currency,
    balance: accountBalance(data, a.id, upTo)
  }))
}
