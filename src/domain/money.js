// Importi: SEMPRE interi in centesimi (unità minori), mai numeri decimali.
// 12.50 CHF → 1250. Così somme e confronti sono esatti.

export const CURRENCIES = ['CHF', 'EUR']

export function isCurrency(code) {
  return CURRENCIES.includes(code)
}

/**
 * Converte un testo digitato in centesimi.
 * Accetta "12.50", "12,50", "1'250.50", "1 250,50", "-3.2", "CHF 7".
 * Restituisce null se il testo non è un importo valido.
 */
export function parseAmount(text) {
  if (typeof text === 'number') {
    return Number.isFinite(text) ? Math.round(text * 100) : null
  }
  if (typeof text !== 'string') return null
  let s = text.trim().replace(/^(CHF|EUR|Fr\.?|€)\s*/i, '').replace(/\s*(CHF|EUR|€)$/i, '')
  s = s.replace(/['’\s]/g, '')
  if (!/^-?\d+([.,]\d{1,2})?$/.test(s)) return null
  const negative = s.startsWith('-')
  const [whole, frac = ''] = s.replace('-', '').split(/[.,]/)
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  return negative ? -cents : cents
}

export function formatAmount(cents, currency = 'CHF', locale = 'it-CH') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}

/**
 * Converte centesimi da una valuta alla valuta di base.
 * `rate` = quante unità della valuta di base vale 1 unità della valuta di origine
 * (es. base CHF, 1 EUR = 0.94 CHF → rate 0.94).
 */
export function convert(cents, rate) {
  if (!Number.isInteger(cents)) throw new TypeError('Importo non intero (centesimi attesi)')
  if (!(rate > 0)) throw new RangeError('Tasso di cambio non valido')
  return Math.round(cents * rate)
}

/**
 * Tasso valido per un mese: l'ultimo registrato in un mese <= `month`.
 * La valuta di base vale sempre 1. Restituisce null se manca.
 */
export function rateFor(currency, month, baseCurrency, exchangeRates = []) {
  if (currency === baseCurrency) return 1
  const candidates = exchangeRates
    .filter((r) => r.currency === currency && r.month <= month)
    .sort((a, b) => (a.month < b.month ? 1 : -1))
  return candidates.length ? candidates[0].rate : null
}
