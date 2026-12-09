// Export UBS INVENTATI: stessa struttura dei file reali, dati di fantasia.
// IBAN e numeri di conto non esistono. Mai mettere qui dati veri.

export const IBAN_A = 'CH00 0000 0000 0000 1111 A'
export const IBAN_B = 'CH00 0000 0000 0000 2222 B'
export const CARD_X = '9000 0000 0001'
export const CARD_Y = '9000 0000 0002'

const head = (iban, from, until, opening, closing, count) => [
  `Account number:;0000 00001111.AA;`,
  `IBAN:;${iban};`,
  `From:;${from};`,
  `Until:;${until};`,
  `Opening balance:;${opening};`,
  `Closing balance:;${closing};`,
  'Valued in:;CHF;',
  `Numbers of transactions in this period:;${count};`,
  '',
  'Trade date;Trade time;Booking date;Value date;Currency;Debit;Credit;Individual amount;Balance;Transaction no.;Description1;Description2;Description3;Footnotes;'
]

// Conto comune: più recente in alto, saldo coerente riga per riga.
export const accountA = [
  ...head(IBAN_A, '2026-03-01', '2026-03-31', '1000.00', '3546.30', 7),
  `2026-03-28;;2026-03-28;2026-03-28;CHF;-500.00;;;3546.30;TX0007;"Persona A e/o Persona B;Via Finta 1; 1000 Città; CH";"TRAPASSO; e-banking payment order";"Account no. IBAN: ${IBAN_B}; Costs: E-Banking booktransfer; Transaction no. TX0007";;`,
  '2026-03-20;;2026-03-20;2026-03-20;CHF;-120.00;;;4046.30;TX0006;"UBS Switzerland AG c/o UBS Card Center;8000 Città";"e-banking payment order";"Transaction no. TX0006";;',
  '2026-03-15;;2026-03-15;2026-03-15;CHF;-80.50;;;4166.30;TX0005;"SUPERMARCHE DEMO-1234 VILLE; Payment UBS TWINT";;"Reason for payment: Rue Test 1; Transaction no. TX0005";;',
  '2026-03-12;14:02:11;2026-03-13;2026-03-12;CHF;-12.40;;;4246.80;TX0004;"CAFE INVENTATO;VILLE";"12345678-0 01/30; Debit card payment";"Transaction no. TX0004";;',
  '2026-03-10;;2026-03-10;2026-03-10;CHF;-300.00;;;4259.20;TX0003;"Cassa Salute Finta SA;Strada 2; 3000 Città";"ABC CONTESTAZIONE; direct debit";"Transaction no. TX0003";;',
  '2026-03-05;;2026-03-05;2026-03-05;CHF;;60.00;;4559.20;TX0002;"Cassa Salute Finta SA;Strada 2; 3000 Città";"credit";"Transaction no. TX0002";;',
  '2026-03-01;;2026-03-01;2026-03-01;CHF;;3499.20;;4499.20;TX0001;"Datore Inventato SA;Via Lavoro 3";"Salary Payment";"Transaction no. TX0001";;'
].join('\n')

// Conto mutuo: l'accredito ha lo stesso numero di transazione del lato del conto comune.
export const accountB = [
  ...head(IBAN_B, '2026-03-01', '2026-03-31', '0.00', '0.00', 2),
  '2026-03-31;;2026-03-31;2026-03-31;CHF;-500.00;;;0.00;MX0001;Maturity;IPOTECA  000000.H1Z 0001;Transaction no. MX0001;;',
  '2026-03-28;;2026-03-28;2026-03-28;CHF;;500.00;;500.00;TX0007;"Persona A e/o Persona B;Via Finta 1";e-banking credit;"Transaction no. TX0007";;'
].join('\n')

// Testo di una riga carta: esercente su 25 caratteri, città su 13, paese su 3.
const t = (merchant, city, country) => merchant.padEnd(25) + city.padEnd(13) + country

// Export carte: due conti carta nello stesso file, una riga in sospeso, due righe identiche.
export const cards = [
  'sep=;',
  'Account number;Card number;Account/Cardholder;Purchase date;Booking text;Sector;Amount;Original currency;Rate;Currency;Debit;Credit;Booked',
  `${CARD_X};1111 11XX XXXX 0001;PERSONA A;30.03.2026;${t('LIBRERIA DEMO', 'Città', 'ITA')};Book stores;20.0;CHF;;CHF;;;`,
  `${CARD_X};;PERSONA A;18.03.2026;IL SUO PAGAMENTO QR;;120.0;CHF;;CHF;;120.0;19.03.2026`,
  `${CARD_X};1111 11XX XXXX 0001;PERSONA A;14.03.2026;${t('CAFFETTERIA DEMO', 'Città', 'CHE')};Grocery stores;1.0;CHF;;CHF;1.0;;15.03.2026`,
  `${CARD_X};1111 11XX XXXX 0001;PERSONA A;14.03.2026;${t('CAFFETTERIA DEMO', 'Città', 'CHE')};Grocery stores;1.0;CHF;;CHF;1.0;;15.03.2026`,
  `${CARD_X};1111 11XX XXXX 0001;PERSONA A;10.03.2026;${t('STREAMING DEMO', 'Paese', 'NLD')};Digital goods;9.9;EUR;0.95;CHF;9.41;;11.03.2026`,
  `${CARD_Y};2222 22XX XXXX 0002;PERSONA B;08.03.2026;${t('NEGOZIO ABITI DEMO', 'Città', 'FRA')};Magasins de vêtements;50.0;CHF;;CHF;50.0;;09.03.2026`,
  '',
  ';;;;Total per currency;;;;;;;;Total',
  ';;;;Total card bookings;;;;;CHF;61.41;120.0;58.59'
].join('\n')

// Le stesse carte esportate una settimana dopo: la riga in sospeso è contabilizzata.
export const cardsLater = cards.replace(
  'Book stores;20.0;CHF;;CHF;;;',
  'Book stores;20.0;CHF;;CHF;20.0;;31.03.2026'
)

export const rules = {
  format: 'family-dragons/rules',
  version: 1,
  categories: [
    { id: 'stipendi', name: 'Stipendi', kind: 'income', group: 'Entrate' },
    { id: 'spesa', name: 'Spesa', kind: 'expense', group: 'Cibo' },
    { id: 'caffe', name: 'Caffè', kind: 'expense', group: 'Cibo' },
    { id: 'cassa-malati', name: 'Cassa malati', kind: 'expense', group: 'Salute' },
    { id: 'salute', name: 'Cure', kind: 'expense', group: 'Salute' },
    { id: 'mutuo', name: 'Mutuo', kind: 'expense', group: 'Casa' },
    { id: 'abbonamenti', name: 'Abbonamenti', kind: 'expense', group: 'Tempo libero' },
    { id: 'abbigliamento', name: 'Abbigliamento', kind: 'expense', group: 'Acquisti' }
  ],
  merchantRules: [
    { contains: 'MATURITY', categoryId: 'mutuo' },
    { contains: 'CASSA SALUTE FINTA', categoryId: 'cassa-malati', incomeCategoryId: 'salute' },
    { contains: 'SUPERMARCHE DEMO', categoryId: 'spesa' }
  ],
  signedRules: [],
  keywordRules: [{ contains: 'CAFE', categoryId: 'caffe', word: true }],
  kindRules: [{ kind: 'Salary Payment', categoryId: 'stipendi' }],
  sectorRules: [
    { anyOf: ['GROCERY', 'ALIMENTATION'], categoryId: 'spesa' },
    { anyOf: ['DIGITAL'], categoryId: 'abbonamenti' },
    { anyOf: ['CLOTHING', 'VETEMENTS'], categoryId: 'abbigliamento' }
  ]
}

const enc = new TextEncoder()
export const utf8 = (s) => enc.encode('﻿' + s)

/** Codifica in Windows-1252 (solo caratteri latini), come fa UBS per alcuni export. */
export function cp1252(s) {
  return Uint8Array.from([...s].map((c) => {
    const code = c.charCodeAt(0)
    if (code > 255) throw new Error(`Carattere non latino: ${c}`)
    return code
  }))
}
