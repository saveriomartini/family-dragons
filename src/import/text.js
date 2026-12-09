// Lettura dei file esportati: codifica e CSV con separatore ";".

/**
 * Bytes → testo. UBS esporta a volte in UTF-8 (con BOM) e a volte in Windows-1252
 * (es. gli export delle carte): prima si prova UTF-8 rigoroso, poi Windows-1252.
 */
export function decodeBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  try {
    return { text: stripBom(new TextDecoder('utf-8', { fatal: true }).decode(u8)), encoding: 'utf-8' }
  } catch {
    return { text: new TextDecoder('windows-1252').decode(u8), encoding: 'windows-1252' }
  }
}

function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s
}

/** Divide il testo in righe CSV con separatore `sep`, rispettando i campi tra virgolette. */
export function parseCsv(text, sep = ';') {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += c
      }
    } else if (c === '"' && field === '') {
      quoted = true
    } else if (c === sep) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/** "-1'234.50" o "1234.5" → centesimi; vuoto → 0. */
export function centsOf(s) {
  const t = String(s ?? '').trim().replace(/['’\s]/g, '')
  if (!t) return 0
  const n = Number(t)
  if (!Number.isFinite(n)) throw new Error(`Importo non valido: ${s}`)
  return Math.round(n * 100)
}
