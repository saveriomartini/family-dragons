// Parser degli export CSV di UBS e-banking.
//
// Due formati:
// - conto: 8 righe di intestazione (conto, IBAN, periodo, saldi…), una riga vuota,
//   l'intestazione delle colonne e una riga per movimento, con numero di transazione
//   e saldo progressivo. Date ISO.
// - carte: "sep=;", intestazione, una riga per movimento (più conti carta nello stesso
//   file), righe di totale in fondo. Date GG.MM.AAAA, nessun numero di transazione.
//
// Le intestazioni cambiano con la lingua dell'e-banking (EN, FR, DE, IT): i parser
// usano quindi la posizione delle colonne, che è la stessa in tutte le lingue.

import { centsOf, decodeBytes, parseCsv } from './text.js'
import { merchantKey } from '../domain/rules.js'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const CH_DAY = /^(\d{2})\.(\d{2})\.(\d{4})$/
const IBAN_RE = /\b(CH\d{2}[ \dA-Z]{12,30})/

export const compactRef = (s) => String(s ?? '').replace(/\s+/g, '').toUpperCase()
// Ultimi 4 caratteri significativi: gli IBAN UBS finiscono con una lettera di controllo.
const last4 = (s) => {
  const c = compactRef(s)
  return /[A-Z]$/.test(c) && c.length > 5 ? c.slice(-5, -1) : c.slice(-4)
}

export function detectFormat(text) {
  const firstLine = text.split(/\r?\n/, 1)[0].trim()
  if (/^sep=;/i.test(firstLine)) return 'ubs-card'
  const lines = text.split(/\r?\n/).slice(0, 12)
  const hasIban = lines.some((l) => IBAN_RE.test(l))
  const hasIsoRows = text.split(/\r?\n/).some((l) => ISO_DAY.test(l.split(';')[0]))
  return hasIban && hasIsoRows ? 'ubs-account' : null
}

/** Legge un file (bytes) di qualunque dei due formati. */
export function parseUbsFile(bytes, fileName = '') {
  const { text, encoding } = decodeBytes(bytes)
  const format = detectFormat(text)
  if (format === 'ubs-account') return { ...parseUbsAccount(text), encoding, fileName }
  if (format === 'ubs-card') return { ...parseUbsCard(text), encoding, fileName }
  throw new Error(`${fileName || 'File'}: formato non riconosciuto (atteso un export CSV di UBS)`)
}

// ---------------------------------------------------------------- conto

function accountKind(d1, d2) {
  const fromD2 = d2.split(';').pop().trim()
  if (d2.trim() && fromD2) return fromD2
  if (d1.includes(';')) return d1.split(';').pop().trim()
  return ''
}

function accountMerchant(d1, d2) {
  if (d1.includes('TWINT') && !d2.trim()) return d1.slice(0, d1.lastIndexOf(';')).trim()
  return d1.split(';')[0].trim()
}

export function parseUbsAccount(text) {
  const rows = parseCsv(text)
  const meta = rows.slice(0, 8).map((r) => r[1] ?? '')
  const ibanLine = rows.slice(0, 8).map((r) => r.join(';')).find((l) => IBAN_RE.test(l)) ?? ''
  const iban = compactRef(ibanLine.match(IBAN_RE)?.[1] ?? '')
  if (!iban) throw new Error('Export del conto senza IBAN')
  const currency = (meta[6] || 'CHF').trim()
  const truncatedNote = meta[7] ?? ''
  const start = rows.findIndex((r) => ISO_DAY.test((r[0] ?? '').trim()))
  const data = start < 0 ? [] : rows.slice(start).filter((r) => ISO_DAY.test((r[0] ?? '').trim()))

  const parsed = data.map((r) => {
    const [trade, , booking, , cur, debit, credit, , balance, txNo, d1 = '', d2 = '', d3 = ''] = r
    const amount = centsOf(debit) + centsOf(credit)
    const merchant = accountMerchant(d1, d2)
    const counterpart = d3.match(/IBAN:\s*(CH[\d ]+[A-Z\d ]*?)(;|$)/)
    return {
      source: 'ubs-account',
      bankRef: iban,
      externalId: `${iban}:${txNo.trim()}`,
      txNo: txNo.trim(),
      date: (booking || trade).trim(),
      amount,
      currency: (cur || currency).trim(),
      balance: balance ? centsOf(balance) : null,
      kind: accountKind(d1, d2),
      merchant,
      merchantKey: merchantKey(merchant),
      counterpartRef: counterpart ? compactRef(counterpart[1]) : null,
      sector: '',
      pending: false,
      text: [d1, d2, d3].filter(Boolean).join(' | ')
    }
  })

  return {
    format: 'ubs-account',
    bankRef: iban,
    label: `Conto …${last4(iban)}`,
    currency,
    openingBalance: centsOf(meta[4]),
    closingBalance: centsOf(meta[5]),
    // Un'informazione testuale e non un numero: l'export ha più di 1000 movimenti ed è troncato.
    truncated: !/^\s*\d+\s*$/.test(truncatedNote) && /1000/.test(truncatedNote),
    rows: parsed,
    balanceErrors: countBalanceErrors(parsed)
  }
}

/** Le righe sono in ordine dal più recente: saldo(i) = saldo(i+1) + importo(i). */
export function countBalanceErrors(rows) {
  let errors = 0
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i]
    const b = rows[i + 1]
    if (a.balance == null || b.balance == null) continue
    if (b.balance + a.amount !== a.balance) errors++
  }
  return errors
}

// ---------------------------------------------------------------- carte

const PAYMENT_TEXT = /PAGAMENTO|TRASFERIMENTO|PAYMENT|ZAHLUNG|VERSEMENT|PAIEMENT|VIREMENT|UEBERWEISUNG|ÜBERWEISUNG/i

export function parseUbsCard(text) {
  const rows = parseCsv(text).slice(1) // salta "sep=;"
  const data = rows.slice(1).filter((r) => r.length >= 13 && (r[0] ?? '').trim() && CH_DAY.test((r[3] ?? '').trim()))
  const totalsRow = rows.filter((r) => r.length >= 13 && !(r[0] ?? '').trim() && (r[9] ?? '').trim()).pop()

  const occurrences = new Map()
  const parsed = data.map((r) => {
    const [account, card, holder, purchase, textRaw, sector, amountRaw, origCur, , , debit, credit, booked] = r
    const [, dd, mm, yyyy] = purchase.trim().match(CH_DAY)
    const date = `${yyyy}-${mm}-${dd}`
    const text = textRaw.trim()
    const pending = !(booked ?? '').trim()
    const isPurchase = Boolean(card.trim())
    let amount = centsOf(credit) - centsOf(debit)
    if (pending && amount === 0) amount = (PAYMENT_TEXT.test(text) && !isPurchase ? 1 : -1) * centsOf(amountRaw)
    const dir = amount >= 0 ? 'C' : 'D'
    const ref = compactRef(account)
    const base = `${ref}|${date}|${text}|${Math.abs(amount)}|${dir}`
    const n = (occurrences.get(base) ?? 0) + 1
    occurrences.set(base, n)
    const merchant = isPurchase ? textRaw.slice(0, 25).trim() : text
    return {
      source: 'ubs-card',
      bankRef: ref,
      externalId: `${base}#${n}`,
      cardNumber: card.trim(),
      holder: holder.trim(),
      date,
      amount,
      currency: 'CHF',
      original: origCur && origCur.trim() !== 'CHF' ? `${amountRaw} ${origCur.trim()}` : null,
      kind: isPurchase ? 'card' : 'card-account',
      merchant,
      merchantKey: merchantKey(merchant),
      counterpartRef: null,
      isCardPayment: !isPurchase && amount > 0 && PAYMENT_TEXT.test(text),
      sector: (sector ?? '').trim(),
      pending,
      text
    }
  })

  const accounts = [...new Set(parsed.map((r) => r.bankRef))].map((ref) => ({
    bankRef: ref,
    label: `Carta …${last4(ref)}`,
    holder: parsed.find((r) => r.bankRef === ref).holder
  }))

  return {
    format: 'ubs-card',
    accounts,
    rows: parsed,
    totals: totalsRow ? { debit: centsOf(totalsRow[10]), credit: centsOf(totalsRow[11]) } : null,
    totalsMatch: totalsRow
      ? parsed.filter((r) => !r.pending && r.amount < 0).reduce((s, r) => s - r.amount, 0) === centsOf(totalsRow[10]) &&
        parsed.filter((r) => !r.pending && r.amount > 0).reduce((s, r) => s + r.amount, 0) === centsOf(totalsRow[11])
      : null
  }
}
