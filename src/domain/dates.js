// Date come stringhe ISO: giorno 'YYYY-MM-DD', mese 'YYYY-MM'.
// Niente oggetti Date nel modello: niente sorprese di fuso orario.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function isMonth(s) {
  return typeof s === 'string' && MONTH_RE.test(s)
}

export function isDay(s) {
  if (typeof s !== 'string' || !DAY_RE.test(s)) return false
  return Number(s.slice(8)) <= daysInMonth(s.slice(0, 7))
}

export function monthOf(day) {
  return day.slice(0, 7)
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + n
  const year = Math.floor(index / 12)
  const mon = (index % 12) + 1
  return `${year}-${String(mon).padStart(2, '0')}`
}

/** Giorno del mese, ridotto all'ultimo giorno se il mese è più corto (31 → 28/29/30). */
export function dayInMonth(month, day) {
  const d = Math.min(day, daysInMonth(month))
  return `${month}-${String(d).padStart(2, '0')}`
}

export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
