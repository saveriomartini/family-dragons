// Dati di ESEMPIO, inventati. Il repository è pubblico:
// qui non deve mai finire un dato reale (nomi, importi, IBAN, conti).

import { SCHEMA_VERSION } from '../domain/model.js'
import { addMonths } from '../domain/dates.js'

export function demoData(month) {
  const prev = addMonths(month, -1)
  return {
    schemaVersion: SCHEMA_VERSION,
    baseCurrency: 'CHF',
    members: [
      { id: 'm_a', name: 'Persona A' },
      { id: 'm_b', name: 'Persona B' }
    ],
    accounts: [
      { id: 'a_joint', name: 'Conto comune', type: 'current', currency: 'CHF', ownerIds: ['m_a', 'm_b'], openingBalance: 500000 },
      { id: 'a_card', name: 'Carta A', type: 'card', currency: 'CHF', ownerIds: ['m_a'], openingBalance: 0 },
      { id: 'a_eur', name: 'Conto EUR', type: 'current', currency: 'EUR', ownerIds: ['m_a'], openingBalance: 120000 }
    ],
    categories: [
      { id: 'c_salary', name: 'Stipendi', kind: 'income' },
      { id: 'c_home', name: 'Casa', kind: 'expense' },
      { id: 'c_food', name: 'Spesa alimentare', kind: 'expense' },
      { id: 'c_health', name: 'Cassa malati', kind: 'expense' },
      { id: 'c_transport', name: 'Trasporti', kind: 'expense' },
      { id: 'c_leisure', name: 'Tempo libero', kind: 'expense' },
      { id: 'c_pets', name: 'Animali', kind: 'expense' }
    ],
    budgets: [
      { categoryId: 'c_home', month: null, amount: 180000 },
      { categoryId: 'c_food', month: null, amount: 90000 },
      { categoryId: 'c_health', month: null, amount: 70000 },
      { categoryId: 'c_transport', month: null, amount: 20000 },
      { categoryId: 'c_leisure', month: null, amount: 30000 },
      { categoryId: 'c_leisure', month, amount: 45000 },
      { categoryId: 'c_pets', month: null, amount: 8000 }
    ],
    recurring: [
      { id: 'r_rent', label: 'Affitto', kind: 'expense', accountId: 'a_joint', categoryId: 'c_home', amount: 180000, frequency: 'monthly', dayOfMonth: 1, startMonth: prev, endMonth: null },
      { id: 'r_health', label: 'Premi cassa malati', kind: 'expense', accountId: 'a_joint', categoryId: 'c_health', amount: 68000, frequency: 'monthly', dayOfMonth: 31, startMonth: prev, endMonth: null },
      { id: 'r_salary', label: 'Stipendio A', kind: 'income', accountId: 'a_joint', categoryId: 'c_salary', amount: 520000, frequency: 'monthly', dayOfMonth: 25, startMonth: prev, endMonth: null }
    ],
    exchangeRates: [{ month: prev, currency: 'EUR', rate: 0.94 }],
    transactions: [
      { id: 't1', kind: 'expense', date: `${month}-01`, accountId: 'a_joint', amount: 180000, categoryId: 'c_home', note: 'Affitto', recurringId: 'r_rent', memberId: 'm_a' },
      { id: 't2', kind: 'expense', date: `${month}-03`, accountId: 'a_card', amount: 14735, categoryId: 'c_food', note: 'Spesa settimanale', memberId: 'm_a' },
      { id: 't3', kind: 'expense', date: `${month}-05`, accountId: 'a_joint', amount: 21890, categoryId: 'c_food', memberId: 'm_b' },
      { id: 't4', kind: 'expense', date: `${month}-06`, accountId: 'a_eur', amount: 4500, categoryId: 'c_leisure', note: 'Cena in Italia', memberId: 'm_a' },
      { id: 't5', kind: 'expense', date: `${month}-08`, accountId: 'a_card', amount: 8800, categoryId: 'c_transport', note: 'Abbonamento', memberId: 'm_a' },
      { id: 't6', kind: 'expense', date: `${month}-09`, accountId: 'a_joint', amount: 9500, categoryId: 'c_pets', note: 'Veterinario', memberId: 'm_b' },
      { id: 't7', kind: 'transfer', date: `${month}-10`, accountId: 'a_joint', toAccountId: 'a_card', amount: 30000, note: 'Saldo carta' },
      { id: 't8', kind: 'expense', date: `${month}-12`, accountId: 'a_card', amount: 3990, note: 'Da categorizzare' }
    ]
  }
}
