// Colori e formati comuni dei grafici.
export const C = {
  ink: '#1d1d1f',
  muted: '#8a8a92',
  grid: '#ececf0',
  fisse: '#5b7189',
  abbonamenti: '#9a82b8',
  variabili: '#6f9a74',
  entrate: '#1d1d1f',
  neg: '#c4463a',
  band: '#e4e7ea',
  ok: '#6f9a74',
  warn: '#d98b2b'
}

/** Centesimi -> "1'234" (CHF senza decimali, apostrofo per le migliaia). */
export const chf = (cents) => `${Math.round(cents / 100)}`.replace(/\B(?=(\d{3})+(?!\d))/g, '’')
export const chfFull = (cents) => `CHF ${chf(cents)}`

export const axisChf = {
  type: 'value',
  axisLabel: { formatter: (v) => chf(v), color: C.muted },
  splitLine: { lineStyle: { color: C.grid } }
}

export const tooltip = { trigger: 'axis', confine: true, valueFormatter: (v) => (v == null ? '—' : chfFull(v)) }

export const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
export const monthLabel = (m) => `${MONTHS_SHORT[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`
