import { describe, expect, it } from 'vitest'
import { convert, formatAmount, parseAmount, rateFor } from '../src/domain/money.js'
import { addMonths, dayInMonth, daysInMonth, isDay, isMonth } from '../src/domain/dates.js'

describe('parseAmount', () => {
  it.each([
    ['12.50', 1250],
    ['12,50', 1250],
    ['12.5', 1250],
    ['7', 700],
    ["1'250.50", 125050],
    ['1 250,50', 125050],
    ['CHF 7.05', 705],
    ['9.90 €', 990],
    ['-3.20', -320],
    [12.34, 1234],
    [0.1 + 0.2, 30]
  ])('%s → %i', (input, expected) => {
    expect(parseAmount(input)).toBe(expected)
  })

  it.each(['', 'abc', '1.234', '12.', '1,2,3', null, undefined, NaN])('rifiuta %s', (input) => {
    expect(parseAmount(input)).toBeNull()
  })
})

describe('formatAmount', () => {
  it('formatta in CHF e EUR', () => {
    // Il separatore delle migliaia varia con la versione ICU: confrontiamo solo cifre e decimali.
    const digits = (s) => s.replace(/[^\d.,-]/g, '').replace(/[’',](?=\d{3})/g, '')
    expect(formatAmount(125050, 'CHF')).toContain('CHF')
    expect(digits(formatAmount(125050, 'CHF'))).toBe('1250.50')
    expect(digits(formatAmount(990, 'EUR'))).toBe('9.90')
  })
})

describe('cambio', () => {
  const rates = [
    { month: '2026-10', currency: 'EUR', rate: 0.95 },
    { month: '2026-12', currency: 'EUR', rate: 0.93 }
  ]
  it('usa l\'ultimo tasso registrato fino al mese', () => {
    expect(rateFor('EUR', '2026-11', 'CHF', rates)).toBe(0.95)
    expect(rateFor('EUR', '2026-12', 'CHF', rates)).toBe(0.93)
    expect(rateFor('EUR', '2027-03', 'CHF', rates)).toBe(0.93)
  })
  it('restituisce null se il tasso manca, 1 per la valuta di base', () => {
    expect(rateFor('EUR', '2026-09', 'CHF', rates)).toBeNull()
    expect(rateFor('CHF', '2026-09', 'CHF', rates)).toBe(1)
  })
  it('converte arrotondando al centesimo', () => {
    expect(convert(4500, 0.94)).toBe(4230)
    expect(convert(333, 0.935)).toBe(311)
    expect(() => convert(10.5, 1)).toThrow()
    expect(() => convert(100, 0)).toThrow()
  })
})

describe('date', () => {
  it('valida mesi e giorni', () => {
    expect(isMonth('2026-12')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isDay('2028-02-29')).toBe(true)
    expect(isDay('2026-02-29')).toBe(false)
    expect(isDay('2026-04-31')).toBe(false)
  })
  it('somma mesi attraverso gli anni', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2026-05', -17)).toBe('2024-12')
  })
  it('riduce il giorno alla fine del mese', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(dayInMonth('2026-02', 31)).toBe('2026-02-28')
    expect(dayInMonth('2026-04', 31)).toBe('2026-04-30')
    expect(dayInMonth('2026-12', 5)).toBe('2026-12-05')
  })
})
