import { describe, expect, it } from 'vitest'
import { demoData } from '../src/data/demo.js'
import { emptyData, validateData } from '../src/domain/model.js'
import { accountBalance } from '../src/domain/balances.js'
import { budgetFor, monthlyReport } from '../src/domain/budget.js'
import { occurrenceIn, recurringForMonth, transactionFromRecurring } from '../src/domain/recurring.js'

const MONTH = '2026-12'
const fresh = () => demoData(MONTH)

describe('validateData', () => {
  it('accetta i dati di esempio e un documento vuoto', () => {
    expect(validateData(fresh())).toEqual([])
    expect(validateData(emptyData())).toEqual([])
  })

  it('segnala riferimenti rotti e importi non interi', () => {
    const d = fresh()
    d.transactions.push({ id: 'bad', kind: 'expense', date: `${MONTH}-02`, accountId: 'nope', amount: 12.5, categoryId: 'c_salary' })
    const errors = validateData(d)
    expect(errors.some((e) => e.includes('conto sconosciuto'))).toBe(true)
    expect(errors.some((e) => e.includes('intero positivo'))).toBe(true)
  })

  it('accetta un rimborso: entrata su una categoria di spesa', () => {
    const d = fresh()
    d.transactions.push({ id: 'refund', kind: 'income', date: `${MONTH}-20`, accountId: 'a_joint', amount: 2000, categoryId: 'c_pets' })
    expect(validateData(d)).toEqual([])
  })

  it('accetta un giroconto con un lato ancora sconosciuto, ma non senza conti', () => {
    const d = fresh()
    d.transactions.push({ id: 'half', kind: 'transfer', date: `${MONTH}-20`, accountId: 'a_joint', toAccountId: null, amount: 5000 })
    expect(validateData(d)).toEqual([])
    d.transactions.push({ id: 'none', kind: 'transfer', date: `${MONTH}-20`, accountId: null, toAccountId: null, amount: 5000 })
    expect(validateData(d)).toContain('Movimento none: giroconto senza conti')
  })

  it('rifiuta chiavi esterne duplicate', () => {
    const d = fresh()
    d.transactions[0].externalId = 'X1'
    d.transactions[1].externalId = 'X1'
    expect(validateData(d)).toContain('Movimento t2: chiave esterna duplicata X1')
  })

  it('richiede almeno un intestatario esistente per conto', () => {
    const d = fresh()
    d.accounts[0].ownerIds = ['m_a', 'm_x']
    expect(validateData(d)).toContain('Conto a_joint: intestatario sconosciuto m_x')
  })

  it('rifiuta id duplicati e giroconti con categoria', () => {
    const d = fresh()
    d.transactions.push({ ...d.transactions[0] })
    d.transactions.find((t) => t.id === 't7').categoryId = 'c_home'
    const errors = validateData(d)
    expect(errors).toContain('transactions: id duplicato t1')
    expect(errors).toContain('Movimento t7: un giroconto non ha categoria')
  })
})

describe('saldi', () => {
  it('tiene conto di uscite, entrate e giroconti', () => {
    const d = fresh()
    // 5000 - 1800 - 218.90 - 95 - 300 (giroconto in uscita)
    expect(accountBalance(d, 'a_joint')).toBe(500000 - 180000 - 21890 - 9500 - 30000)
    // 0 - 147.35 - 88 + 300 - 39.90
    expect(accountBalance(d, 'a_card')).toBe(-14735 - 8800 + 30000 - 3990)
    expect(accountBalance(d, 'a_eur')).toBe(120000 - 4500)
  })

  it('filtra per data', () => {
    expect(accountBalance(fresh(), 'a_joint', `${MONTH}-01`)).toBe(500000 - 180000)
  })

  it('gestisce un giroconto tra valute diverse con toAmount', () => {
    const d = fresh()
    d.transactions.push({ id: 'fx', kind: 'transfer', date: `${MONTH}-15`, accountId: 'a_joint', toAccountId: 'a_eur', amount: 10000, toAmount: 10600 })
    expect(accountBalance(d, 'a_eur')).toBe(120000 - 4500 + 10600)
  })
})

describe('budget mensile', () => {
  it('il budget del mese vince su quello standard', () => {
    const d = fresh()
    expect(budgetFor(d, 'c_leisure', MONTH)).toBe(45000)
    expect(budgetFor(d, 'c_leisure', '2027-01')).toBe(30000)
    expect(budgetFor(d, 'c_salary', MONTH)).toBeNull()
  })

  it('somma lo speso per categoria convertendo gli EUR e esclude i giroconti', () => {
    const r = monthlyReport(fresh(), MONTH)
    const row = (id) => r.rows.find((x) => x.categoryId === id)
    expect(row('c_food').spent).toBe(14735 + 21890)
    expect(row('c_leisure').spent).toBe(4230) // 45 EUR × 0.94
    expect(row('c_pets').over).toBe(true)
    expect(row('c_pets').remaining).toBe(8000 - 9500)
    expect(r.uncategorized).toBe(3990)
    expect(r.expense).toBe(180000 + 14735 + 21890 + 4230 + 8800 + 9500 + 3990)
    expect(r.income).toBe(0)
    expect(r.missingRates).toEqual([])
  })

  it('un rimborso riduce lo speso della sua categoria', () => {
    const d = fresh()
    d.transactions.push({ id: 'refund', kind: 'income', date: `${MONTH}-20`, accountId: 'a_joint', amount: 2000, categoryId: 'c_pets' })
    const r = monthlyReport(d, MONTH)
    expect(r.rows.find((x) => x.categoryId === 'c_pets').spent).toBe(9500 - 2000)
    expect(r.income).toBe(0)
  })

  it('un\'uscita su una categoria di entrata la riduce', () => {
    const d = fresh()
    d.transactions.push({ id: 'in', kind: 'income', date: `${MONTH}-25`, accountId: 'a_joint', amount: 520000, categoryId: 'c_salary' })
    d.transactions.push({ id: 'back', kind: 'expense', date: `${MONTH}-26`, accountId: 'a_joint', amount: 20000, categoryId: 'c_salary' })
    const r = monthlyReport(d, MONTH)
    expect(r.incomeRows.find((x) => x.categoryId === 'c_salary').amount).toBe(500000)
    expect(r.income).toBe(500000)
  })

  it('le entrate non compaiono tra le righe di spesa', () => {
    const r = monthlyReport(fresh(), MONTH)
    expect(r.rows.some((x) => x.categoryId === 'c_salary')).toBe(false)
  })

  it('segnala i movimenti senza tasso di cambio invece di inventarne uno', () => {
    const d = fresh()
    d.exchangeRates = []
    const r = monthlyReport(d, MONTH)
    expect(r.missingRates).toEqual(['EUR'])
    expect(r.rows.find((x) => x.categoryId === 'c_leisure').spent).toBe(0)
  })
})

describe('ricorrenze', () => {
  it('mensile: riduce il 31 all\'ultimo giorno del mese', () => {
    const r = fresh().recurring.find((x) => x.id === 'r_health')
    expect(occurrenceIn(r, '2027-02')).toBe('2027-02-28')
  })

  it('rispetta inizio e fine', () => {
    const r = { frequency: 'monthly', dayOfMonth: 1, startMonth: '2026-11', endMonth: '2027-01' }
    expect(occurrenceIn(r, '2026-10')).toBeNull()
    expect(occurrenceIn(r, '2027-01')).toBe('2027-01-01')
    expect(occurrenceIn(r, '2027-02')).toBeNull()
  })

  it('annuale: cade solo nel mese indicato', () => {
    const r = { frequency: 'yearly', monthOfYear: 3, dayOfMonth: 15, startMonth: '2026-01', endMonth: null }
    expect(occurrenceIn(r, '2027-03')).toBe('2027-03-15')
    expect(occurrenceIn(r, '2027-04')).toBeNull()
  })

  it('distingue ricorrenze già registrate e da registrare', () => {
    const list = recurringForMonth(fresh(), MONTH)
    expect(list.map((x) => [x.recurringId, x.transactionId])).toEqual([
      ['r_rent', 't1'],
      ['r_salary', null],
      ['r_health', null]
    ])
  })

  it('genera un movimento valido da una ricorrenza', () => {
    const d = fresh()
    d.transactions.push(transactionFromRecurring(d.recurring[2], MONTH, 't_new'))
    expect(validateData(d)).toEqual([])
    expect(monthlyReport(d, MONTH).income).toBe(520000)
  })
})
