// Unisce nei dati le righe lette dagli export bancari.
//
// 1. Conti: ogni file è collegato a un conto tramite `bankRef` (IBAN o numero del
//    conto carta); se il conto non esiste viene creato.
// 2. Deduplica: una riga già importata ha lo stesso `externalId` (conto + numero di
//    transazione per i conti; conto carta + data + testo + importo + occorrenza per le
//    carte). Un movimento di carta in sospeso viene aggiornato quando arriva contabilizzato.
// 3. Giroconti:
//    a. tra due conti propri con lo stesso numero di transazione (UBS usa lo stesso
//       numero sui due lati di un trasferimento interno);
//    b. verso un IBAN proprio non ancora importato: l'altro lato si aggancia dopo;
//    c. pagamento della carta dal conto ↔ accredito sul conto carta (stesso importo,
//       date entro 5 giorni). Se un lato manca, il giroconto resta aperto e si chiude
//       al prossimo import.
// 4. Il resto diventa entrata o uscita, categorizzata con le regole dell'utente.
//
// Funzione pura: restituisce dati nuovi e un rapporto; non salva niente.

import { newId, validateData } from './model.js'
import { categorize } from './rules.js'
import { InvalidDataError } from '../data/repository.js'

const DAY = 86400000
const daysBetween = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY
const txNoOf = (externalId) => (externalId && externalId.includes(':') ? externalId.split(':').pop() : null)
const JOINT_TRANSFER_KINDS = ['e-banking payment order', 'e-banking credit', 'credit', 'virement e-banking', 'crédit e-banking']

function isCardPaymentOut(row) {
  return row.source === 'ubs-account' && row.amount < 0 &&
    (row.kind === 'Payment to card' || /UBS CARD/i.test(row.text))
}

function effect(accountId, t) {
  if (t.kind === 'income') return t.accountId === accountId ? t.amount : 0
  if (t.kind === 'expense') return t.accountId === accountId ? -t.amount : 0
  let d = 0
  if (t.accountId === accountId) d -= t.amount
  if (t.toAccountId === accountId) d += t.toAmount ?? t.amount
  return d
}

export function importFiles(data, files) {
  // Copia profonda via JSON: i dati sono JSON puro e nel browser possono arrivare come
  // oggetto reattivo di Vue, che structuredClone rifiuta.
  const next = JSON.parse(JSON.stringify(data))
  const report = {
    files: [],
    createdAccounts: [],
    added: 0,
    duplicates: 0,
    updated: 0,
    transfersPaired: 0,
    transfersOpen: 0,
    transfersClosed: 0,
    categorized: 0,
    uncategorized: 0
  }

  // --- membri e conti
  if (next.members.length === 0) next.members.push({ id: 'm_famiglia', name: 'Famiglia' })
  const ownerIds = next.members.map((m) => m.id)
  const byRef = new Map(next.accounts.filter((a) => a.bankRef).map((a) => [a.bankRef, a]))
  const ensureAccount = (bankRef, name, type, currency = 'CHF') => {
    let a = byRef.get(bankRef)
    if (!a) {
      a = { id: newId('a'), name, type, currency, ownerIds: [...ownerIds], openingBalance: 0, bankRef }
      next.accounts.push(a)
      byRef.set(bankRef, a)
      report.createdAccounts.push(name)
    }
    return a
  }
  for (const f of files) {
    if (f.format === 'ubs-account') ensureAccount(f.bankRef, f.label, 'current', f.currency)
    else for (const acc of f.accounts) ensureAccount(acc.bankRef, `${acc.label} ${titleCase(acc.holder)}`.trim(), 'card')
  }

  // --- deduplica
  const index = new Map()
  for (const t of next.transactions) {
    if (t.externalId) index.set(t.externalId, t)
    if (t.toExternalId) index.set(t.toExternalId, t)
  }
  const candidates = new Map()
  for (const f of files) {
    const stat = {
      fileName: f.fileName,
      format: f.format,
      label: f.format === 'ubs-account' ? f.label : f.accounts.map((a) => a.label).join(', '),
      rows: f.rows.length,
      added: 0,
      duplicates: 0,
      encoding: f.encoding,
      truncated: Boolean(f.truncated),
      balanceErrors: f.balanceErrors ?? 0,
      totalsMatch: f.totalsMatch ?? null
    }
    for (const row of f.rows) {
      const existing = index.get(row.externalId)
      if (existing) {
        stat.duplicates++
        report.duplicates++
        if (existing.pending && !row.pending) {
          existing.pending = false
          report.updated++
        }
        continue
      }
      const prev = candidates.get(row.externalId)
      if (prev) {
        stat.duplicates++
        report.duplicates++
        if (prev.pending && !row.pending) prev.pending = false
        continue
      }
      candidates.set(row.externalId, { ...row, accountId: byRef.get(row.bankRef).id, file: stat })
    }
    report.files.push(stat)
  }
  const pool = [...candidates.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const used = new Set()
  const bankRefs = new Set(next.accounts.filter((a) => a.type !== 'card' && a.bankRef).map((a) => a.bankRef))

  const transfer = (fields) => {
    const t = { id: newId('t'), kind: 'transfer', ...fields }
    next.transactions.push(t)
    return t
  }

  // --- a. stesso numero di transazione su due conti propri
  const byTxNo = new Map()
  const addTx = (key, entry) => {
    if (!key) return
    if (!byTxNo.has(key)) byTxNo.set(key, [])
    byTxNo.get(key).push(entry)
  }
  for (const row of pool) if (row.source === 'ubs-account') addTx(row.txNo, { row })
  for (const t of next.transactions) {
    if (!t.externalId?.includes(':') && !t.toExternalId?.includes(':')) continue
    if (t.kind === 'transfer' && t.accountId != null && t.toAccountId != null) continue
    addTx(txNoOf(t.externalId ?? t.toExternalId), { t })
  }
  for (const entries of byTxNo.values()) {
    const fresh = entries.filter((e) => e.row && !used.has(e.row.externalId))
    if (!fresh.length || entries.length !== 2) continue
    const sides = entries.map((e) => (e.row ? sideOfRow(e.row) : sideOfTx(e.t)))
    if (sides.some((s) => s == null) || sides[0].accountId === sides[1].accountId) continue
    if (sides[0].amount + sides[1].amount !== 0) continue
    const [out, inn] = sides[0].amount < 0 ? sides : [sides[1], sides[0]]
    const existing = entries.find((e) => e.t)?.t
    const fields = {
      date: out.date,
      accountId: out.accountId,
      toAccountId: inn.accountId,
      amount: Math.abs(out.amount),
      externalId: out.externalId,
      toExternalId: inn.externalId,
      note: out.merchant ?? inn.merchant ?? 'Giroconto'
    }
    if (existing) {
      replaceWithTransfer(next, existing, fields)
      report.transfersClosed++
    } else {
      transfer(fields)
      report.transfersPaired++
    }
    for (const e of fresh) used.add(e.row.externalId)
  }

  // --- b. verso un IBAN proprio (l'altro lato arriverà con il suo export)
  for (const row of pool) {
    if (used.has(row.externalId) || row.source !== 'ubs-account') continue
    const own = row.counterpartRef && bankRefs.has(row.counterpartRef) && row.counterpartRef !== row.bankRef
    const joint = !own && / e\/o\b/i.test(row.merchant) && JOINT_TRANSFER_KINDS.includes(row.kind.toLowerCase())
    if (!own && !joint) continue
    const other = own ? byRef.get(row.counterpartRef) : null
    const otherExt = own ? `${row.counterpartRef}:${row.txNo}` : null
    const fields = row.amount < 0
      ? { accountId: row.accountId, toAccountId: other?.id ?? null, externalId: row.externalId, toExternalId: otherExt }
      : { accountId: other?.id ?? null, toAccountId: row.accountId, externalId: otherExt, toExternalId: row.externalId }
    transfer({ date: row.date, amount: Math.abs(row.amount), note: row.merchant, ...fields })
    used.add(row.externalId)
    if (other) report.transfersPaired++
    else report.transfersOpen++
  }

  // --- c. pagamenti delle carte
  const outs = pool.filter((r) => !used.has(r.externalId) && isCardPaymentOut(r))
  const ins = pool.filter((r) => !used.has(r.externalId) && r.isCardPayment)
  const openOuts = next.transactions.filter((t) => t.kind === 'transfer' && t.transferType === 'card-payment' && t.toAccountId == null)
  const openIns = next.transactions.filter((t) => t.kind === 'transfer' && t.transferType === 'card-payment' && t.accountId == null)
  const takeNearest = (list, amount, date, isUsed) => {
    let best = null
    for (const x of list) {
      if (isUsed(x) || Math.abs(x.amount) !== amount) continue
      const d = daysBetween(x.date, date)
      if (d <= 5 && (!best || d < best.d)) best = { x, d }
    }
    return best?.x ?? null
  }
  const takenTx = new Set()
  for (const o of outs) {
    const amount = -o.amount
    const i = takeNearest(ins, amount, o.date, (x) => used.has(x.externalId))
    if (i) {
      transfer(cardTransfer(o, i))
      used.add(o.externalId)
      used.add(i.externalId)
      report.transfersPaired++
      continue
    }
    const t = takeNearest(openIns, amount, o.date, (x) => takenTx.has(x.id))
    if (t) {
      t.accountId = o.accountId
      t.externalId = o.externalId
      t.date = o.date
      takenTx.add(t.id)
      used.add(o.externalId)
      report.transfersClosed++
    }
  }
  for (const i of ins) {
    if (used.has(i.externalId)) continue
    const t = takeNearest(openOuts, i.amount, i.date, (x) => takenTx.has(x.id))
    if (t) {
      t.toAccountId = i.accountId
      t.toExternalId = i.externalId
      takenTx.add(t.id)
      used.add(i.externalId)
      report.transfersClosed++
    }
  }
  for (const o of outs) {
    if (used.has(o.externalId)) continue
    transfer({ date: o.date, accountId: o.accountId, toAccountId: null, amount: -o.amount, externalId: o.externalId, transferType: 'card-payment', note: o.merchant })
    used.add(o.externalId)
    report.transfersOpen++
  }
  for (const i of ins) {
    if (used.has(i.externalId)) continue
    transfer({ date: i.date, accountId: null, toAccountId: i.accountId, amount: i.amount, toExternalId: i.externalId, transferType: 'card-payment', note: i.merchant })
    used.add(i.externalId)
    report.transfersOpen++
  }

  // --- entrate e uscite
  for (const row of pool) {
    if (used.has(row.externalId)) {
      row.file.added++
      report.added++
      continue
    }
    const { categoryId } = categorize(row, next.categoryRules)
    const known = categoryId && next.categories.some((c) => c.id === categoryId)
    const t = {
      id: newId('t'),
      kind: row.amount >= 0 ? 'income' : 'expense',
      date: row.date,
      accountId: row.accountId,
      amount: Math.abs(row.amount),
      categoryId: known ? categoryId : null,
      categorySource: known ? 'rule' : null,
      externalId: row.externalId,
      merchant: row.merchant,
      merchantKey: row.merchantKey,
      bankKind: row.kind,
      description: row.text,
      ...(row.sector ? { sector: row.sector } : {}),
      ...(row.pending ? { pending: true } : {}),
      ...(row.balance != null ? { bankBalance: row.balance } : {}),
      ...(row.original ? { note: row.original } : {})
    }
    if (t.amount === 0) continue
    next.transactions.push(t)
    row.file.added++
    report.added++
    if (known) report.categorized++
    else report.uncategorized++
  }

  // --- saldi di apertura dei conti bancari: coerenti con l'ultimo saldo noto dalla banca
  for (const f of files) {
    if (f.format !== 'ubs-account' || !f.rows.length) continue
    const a = byRef.get(f.bankRef)
    const latest = f.rows.reduce((m, r) => (r.date > m ? r.date : m), f.rows[0].date)
    if (!a.lastKnownBalance || latest >= a.lastKnownBalance.date) {
      a.lastKnownBalance = { date: latest, amount: f.closingBalance }
    }
  }
  for (const a of next.accounts) {
    if (!a.lastKnownBalance) continue
    const sum = next.transactions
      .filter((t) => t.date <= a.lastKnownBalance.date)
      .reduce((s, t) => s + effect(a.id, t), 0)
    a.openingBalance = a.lastKnownBalance.amount - sum
  }

  next.transactions.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
  const errors = validateData(next)
  if (errors.length) throw new InvalidDataError(errors)
  return { data: next, report }
}

function sideOfRow(row) {
  return { accountId: row.accountId, amount: row.amount, date: row.date, externalId: row.externalId, merchant: row.merchant }
}

function sideOfTx(t) {
  if (t.kind === 'transfer') {
    if (t.accountId != null && t.toAccountId == null) return { accountId: t.accountId, amount: -t.amount, date: t.date, externalId: t.externalId, merchant: t.note }
    if (t.toAccountId != null && t.accountId == null) return { accountId: t.toAccountId, amount: t.amount, date: t.date, externalId: t.toExternalId, merchant: t.note }
    return null
  }
  return { accountId: t.accountId, amount: t.kind === 'income' ? t.amount : -t.amount, date: t.date, externalId: t.externalId, merchant: t.merchant }
}

function replaceWithTransfer(data, existing, fields) {
  const i = data.transactions.indexOf(existing)
  data.transactions[i] = { id: existing.id, kind: 'transfer', ...fields }
}

function cardTransfer(out, inn) {
  return {
    date: out.date,
    accountId: out.accountId,
    toAccountId: inn.accountId,
    amount: -out.amount,
    externalId: out.externalId,
    toExternalId: inn.externalId,
    transferType: 'card-payment',
    note: 'Pagamento carta'
  }
}

function titleCase(s) {
  return String(s ?? '').toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase())
}
