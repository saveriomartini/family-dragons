import { describe, expect, it } from 'vitest'
import { decodeBytes, parseCsv, centsOf } from '../src/import/text.js'
import { detectFormat, parseUbsFile } from '../src/import/ubs.js'
import { importFiles } from '../src/domain/importer.js'
import { categorize, loadRules, merchantKey, reapplyRules, validateRulesFile } from '../src/domain/rules.js'
import { emptyData, validateData } from '../src/domain/model.js'
import { accountBalance } from '../src/domain/balances.js'
import { monthlyReport } from '../src/domain/budget.js'
import { IBAN_A, IBAN_B, accountA, accountB, cards, cardsLater, cp1252, rules, utf8 } from './fixtures.js'

const parse = (s, name, encode = utf8) => parseUbsFile(encode(s), name)
const withRules = () => loadRules(emptyData(), rules).data
const compact = (s) => s.replace(/\s+/g, '')

describe('lettura dei file', () => {
  it('riconosce UTF-8 con BOM e Windows-1252', () => {
    expect(decodeBytes(utf8('Città')).text).toBe('Città')
    expect(decodeBytes(cp1252('Neuchâtel Hôpital')).encoding).toBe('windows-1252')
    expect(decodeBytes(cp1252('Neuchâtel Hôpital')).text).toBe('Neuchâtel Hôpital')
  })

  it('legge campi tra virgolette con ";" e virgolette doppie', () => {
    expect(parseCsv('a;"b;c";"d ""e"""\n1;2;3')).toEqual([['a', 'b;c', 'd "e"'], ['1', '2', '3']])
  })

  it('converte gli importi in centesimi', () => {
    expect(centsOf('-1234.5')).toBe(-123450)
    expect(centsOf("1'000.05")).toBe(100005)
    expect(centsOf('')).toBe(0)
  })

  it('riconosce i due formati', () => {
    expect(detectFormat(accountA)).toBe('ubs-account')
    expect(detectFormat(cards)).toBe('ubs-card')
    expect(detectFormat('a;b;c')).toBeNull()
    expect(() => parse('x;y', 'altro.csv')).toThrow('formato non riconosciuto')
  })
})

describe('export del conto', () => {
  const f = parse(accountA, 'conto.csv')

  it('legge IBAN, saldi e righe', () => {
    expect(f.bankRef).toBe(compact(IBAN_A))
    expect(f.rows).toHaveLength(7)
    expect(f.closingBalance).toBe(354630)
    expect(f.truncated).toBe(false)
    expect(f.balanceErrors).toBe(0)
  })

  it('estrae esercente, tipo e controparte', () => {
    const twint = f.rows.find((r) => r.txNo === 'TX0005')
    expect(twint.merchant).toBe('SUPERMARCHE DEMO-1234 VILLE')
    expect(twint.merchantKey).toBe('SUPERMARCHE DEMO VILLE')
    expect(twint.kind).toBe('Payment UBS TWINT')
    const debit = f.rows.find((r) => r.txNo === 'TX0004')
    expect(debit.kind).toBe('Debit card payment')
    expect(debit.date).toBe('2026-03-13')
    expect(f.rows.find((r) => r.txNo === 'TX0007').counterpartRef).toBe(compact(IBAN_B))
  })

  it('segnala un saldo incoerente (movimento mancante)', () => {
    const broken = accountA.split('\n').filter((l) => !l.includes('TX0004')).join('\n')
    expect(parse(broken, 'x').balanceErrors).toBe(1)
  })

  it('riconosce un export troncato a 1000 movimenti', () => {
    const t = accountA.replace(';7;', ';More than 1000 transactions have been registered for this period. Only the first 1000 are exported.;')
    expect(parse(t, 'x').truncated).toBe(true)
  })
})

describe('export delle carte', () => {
  const f = parse(cards, 'carte.csv', cp1252)

  it('legge più conti carta, totali e righe in sospeso', () => {
    expect(f.accounts.map((a) => a.bankRef)).toEqual(['900000000001', '900000000002'])
    expect(f.rows).toHaveLength(6)
    expect(f.totalsMatch).toBe(true)
    const pending = f.rows.find((r) => r.pending)
    expect(pending.amount).toBe(-2000)
    expect(pending.merchant).toBe('LIBRERIA DEMO')
    expect(f.encoding).toBe('windows-1252')
  })

  it('distingue le righe identiche con un numero di occorrenza', () => {
    const ids = f.rows.filter((r) => r.merchant === 'CAFFETTERIA DEMO').map((r) => r.externalId)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('riconosce il pagamento della fattura e la valuta originale', () => {
    expect(f.rows.find((r) => r.isCardPayment).amount).toBe(12000)
    expect(f.rows.find((r) => r.merchant === 'STREAMING DEMO').original).toBe('9.9 EUR')
  })

  it('legge le intestazioni in francese', () => {
    const fr = cards.replace(/^Account number;.*$/m, 'Numéro de compte;Numéro de carte;Titulaire;Date d\'achat;Texte comptable;Secteur;Montant;Monnaie originale;Cours;Monnaie;Débit;Crédit;Ecriture')
    expect(parse(fr, 'fr.csv', cp1252).rows).toHaveLength(6)
  })
})

describe('regole', () => {
  it('normalizza i nomi degli esercenti', () => {
    expect(merchantKey('TWINT * Coop-1234 Neuchâtel SA')).toBe('COOP NEUCHATEL')
    expect(merchantKey('PAYPAL *STREAMING  35314369001  DEU')).toBe('STREAMING DEU')
  })

  it('applica esercente, segno, parola intera, tipo e settore nell\'ordine', () => {
    const r = rules
    expect(categorize({ merchantKey: 'CASSA SALUTE FINTA', amount: -100 }, r).categoryId).toBe('cassa-malati')
    expect(categorize({ merchantKey: 'CASSA SALUTE FINTA', amount: 100 }, r).categoryId).toBe('salute')
    expect(categorize({ merchantKey: 'CAFE INVENTATO', amount: -1 }, r).categoryId).toBe('caffe')
    expect(categorize({ merchantKey: 'CAFETERIA X', amount: -1 }, r).categoryId).toBeNull()
    expect(categorize({ merchantKey: 'DATORE', amount: 1, kind: 'Salary Payment' }, r).categoryId).toBe('stipendi')
    expect(categorize({ merchantKey: 'X', amount: -1, sector: 'Magasins de vêtements' }, r).categoryId).toBe('abbigliamento')
    expect(categorize({ merchantKey: 'X', amount: -1 }, null).categoryId).toBeNull()
  })

  it('valida il file di regole', () => {
    expect(validateRulesFile(rules)).toEqual([])
    expect(validateRulesFile({ format: 'altro' })).toHaveLength(1)
    const bad = { ...rules, merchantRules: [{ contains: 'X', categoryId: 'inesistente' }] }
    expect(validateRulesFile(bad)).toContain('Regola verso una categoria inesistente: inesistente')
  })

  it('carica le regole senza duplicare le categorie', () => {
    const once = loadRules(emptyData(), rules)
    expect(once.addedCategories).toBe(8)
    expect(loadRules(once.data, rules).addedCategories).toBe(0)
  })
})

describe('import nei dati', () => {
  const files = () => [parse(accountA, 'a.csv'), parse(accountB, 'b.csv'), parse(cards, 'c.csv', cp1252)]

  it('crea i conti, importa e produce dati validi', () => {
    const { data, report } = importFiles(withRules(), files())
    expect(validateData(data)).toEqual([])
    expect(report.createdAccounts).toHaveLength(4)
    expect(report.added).toBe(15) // righe importate
    expect(data.transactions).toHaveLength(13) // i 2 giroconti uniscono due righe ciascuno
  })

  it('abbina il giroconto tra conti con lo stesso numero di transazione', () => {
    const { data } = importFiles(withRules(), files())
    const t = data.transactions.filter((x) => x.kind === 'transfer' && x.transferType !== 'card-payment')
    expect(t).toHaveLength(1)
    expect(t[0].amount).toBe(50000)
    expect(t[0].externalId).toBe(`${compact(IBAN_A)}:TX0007`)
    expect(t[0].toExternalId).toBe(`${compact(IBAN_B)}:TX0007`)
  })

  it('abbina il pagamento della carta con l\'accredito sul conto carta', () => {
    const { data } = importFiles(withRules(), files())
    const t = data.transactions.find((x) => x.transferType === 'card-payment')
    expect(t.accountId).not.toBeNull()
    expect(t.toAccountId).not.toBeNull()
    expect(t.amount).toBe(12000)
  })

  it('lascia aperto il giroconto se manca l\'altro lato e lo chiude al prossimo import', () => {
    const first = importFiles(withRules(), [parse(accountA, 'a.csv')])
    const open = first.data.transactions.filter((t) => t.kind === 'transfer')
    expect(open).toHaveLength(2)
    expect(first.report.transfersPaired + first.report.transfersOpen).toBe(2)
    const second = importFiles(first.data, [parse(accountB, 'b.csv'), parse(cards, 'c.csv', cp1252)])
    expect(second.report.duplicates).toBe(0)
    expect(second.report.transfersClosed).toBe(2) // il lato del mutuo e quello della carta
    const transfers = second.data.transactions.filter((t) => t.kind === 'transfer')
    expect(transfers.every((t) => t.accountId && t.toAccountId)).toBe(true)
  })

  it('funziona anche importando prima il mutuo e poi il conto comune', () => {
    const first = importFiles(withRules(), [parse(accountB, 'b.csv')])
    const second = importFiles(first.data, [parse(accountA, 'a.csv'), parse(cards, 'c.csv', cp1252)])
    const transfers = second.data.transactions.filter((t) => t.kind === 'transfer')
    expect(transfers).toHaveLength(2)
    expect(transfers.every((t) => t.accountId && t.toAccountId)).toBe(true)
    expect(validateData(second.data)).toEqual([])
  })

  it('reimportare gli stessi file non aggiunge niente', () => {
    const first = importFiles(withRules(), files())
    const again = importFiles(first.data, files())
    expect(again.report.added).toBe(0)
    expect(again.report.duplicates).toBe(15)
    expect(again.data.transactions).toHaveLength(13)
  })

  it('aggiorna la riga in sospeso quando arriva contabilizzata', () => {
    const first = importFiles(withRules(), files())
    expect(first.data.transactions.filter((t) => t.pending)).toHaveLength(1)
    const later = importFiles(first.data, [parse(cardsLater, 'c2.csv', cp1252)])
    expect(later.report.added).toBe(0)
    expect(later.report.updated).toBe(1)
    expect(later.data.transactions.filter((t) => t.pending)).toHaveLength(0)
  })

  it('tiene le due righe identiche della carta', () => {
    const { data } = importFiles(withRules(), files())
    expect(data.transactions.filter((t) => t.merchant === 'CAFFETTERIA DEMO')).toHaveLength(2)
  })

  it('categorizza con le regole, rimborsi compresi', () => {
    const { data, report } = importFiles(withRules(), files())
    const cat = (m) => data.transactions.find((t) => t.merchant?.startsWith(m))?.categoryId
    expect(cat('SUPERMARCHE DEMO')).toBe('spesa')
    expect(cat('Datore')).toBe('stipendi')
    expect(cat('Maturity')).toBe('mutuo')
    expect(cat('NEGOZIO ABITI')).toBe('abbigliamento')
    const refund = data.transactions.find((t) => t.merchant?.startsWith('Cassa Salute') && t.kind === 'income')
    expect(refund.categoryId).toBe('salute')
    expect(report.uncategorized).toBe(1) // LIBRERIA DEMO: nessuna regola
  })

  it('i saldi dei conti coincidono con quelli della banca', () => {
    const { data } = importFiles(withRules(), files())
    const a = data.accounts.find((x) => x.bankRef === compact(IBAN_A))
    const b = data.accounts.find((x) => x.bankRef === compact(IBAN_B))
    expect(accountBalance(data, a.id)).toBe(354630)
    expect(accountBalance(data, b.id)).toBe(0)
  })

  it('il rapporto del mese esclude i giroconti', () => {
    const { data } = importFiles(withRules(), files())
    const r = monthlyReport(data, '2026-03')
    expect(r.income).toBe(349920)
    // uscite: spesa 80.50 + caffè 12.40 + cassa malati 300 − rimborso 60 + mutuo 500
    //         + carta: caffè 2.00 (spesa), streaming 9.41, abiti 50, libreria 20 (in sospeso)
    expect(r.expense).toBe(8050 + 1240 + 30000 - 6000 + 50000 + 200 + 941 + 5000 + 2000)
  })

  it('riapplica le regole senza toccare le scelte manuali', () => {
    const { data } = importFiles(emptyData(), files())
    expect(data.transactions.filter((t) => t.categoryId)).toHaveLength(0)
    const loaded = loadRules(data, rules).data
    const manual = loaded.transactions.find((t) => t.merchant?.startsWith('SUPERMARCHE'))
    manual.categoryId = 'caffe'
    manual.categorySource = 'manual'
    const { data: after, changed } = reapplyRules(loaded)
    expect(changed).toBeGreaterThan(0)
    expect(after.transactions.find((t) => t.id === manual.id).categoryId).toBe('caffe')
    expect(after.transactions.find((t) => t.merchant?.startsWith('Datore')).categoryId).toBe('stipendi')
  })
})

describe('regole con condizione sul testo', () => {
  it('textContains restringe la regola alla causale', () => {
    const r = { merchantRules: [
      { contains: 'STATO DEMO', textContains: 'TRASFERTA', categoryId: 'imposte', incomeCategoryId: 'altre-entrate' },
      { contains: 'STATO DEMO', categoryId: 'imposte' }
    ] }
    expect(categorize({ merchantKey: 'STATO DEMO', amount: 100, text: 'Rimborso trasferta 05/2026' }, r).categoryId).toBe('altre-entrate')
    expect(categorize({ merchantKey: 'STATO DEMO', amount: 100, text: 'Restituzione imposta' }, r).categoryId).toBe('imposte')
  })
})

describe('ricaricare la configurazione', () => {
  it('aggiorna nome e gruppo delle categorie esistenti', () => {
    const first = loadRules(emptyData(), rules).data
    const renamed = { ...rules, categories: rules.categories.map((c) => (c.id === 'mutuo' ? { ...c, name: 'Ipoteca', group: 'Abitazione' } : c)) }
    const again = loadRules(first, renamed).data
    const c = again.categories.find((x) => x.id === 'mutuo')
    expect(c.name).toBe('Ipoteca')
    expect(c.group).toBe('Abitazione')
    expect(again.categories).toHaveLength(first.categories.length)
  })
})
