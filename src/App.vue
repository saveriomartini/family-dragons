<script setup>
// Schermata provvisoria: mostra il budget del mese per verificare che dominio,
// repository e deploy funzionino. Le schermate vere arrivano nei prossimi passi.
import { computed, onMounted, ref } from 'vue'
import { createLocalRepository } from './data/repository.js'
import { demoData } from './data/demo.js'
import { monthlyReport } from './domain/budget.js'
import { recurringForMonth } from './domain/recurring.js'
import { addMonths, currentMonth } from './domain/dates.js'
import { formatAmount } from './domain/money.js'

const repo = createLocalRepository()
const data = ref(null)
const month = ref(currentMonth())
const error = ref('')

const isEmpty = computed(() => data.value && data.value.accounts.length === 0)
const report = computed(() => (data.value ? monthlyReport(data.value, month.value) : null))
const pending = computed(() =>
  data.value ? recurringForMonth(data.value, month.value).filter((r) => !r.transactionId) : []
)

const money = (cents) => (cents == null ? '—' : formatAmount(cents, report.value.currency))
const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('it-CH', { month: 'long', year: 'numeric' })
})

onMounted(async () => {
  try {
    data.value = await repo.load()
  } catch (e) {
    error.value = e.message
  }
})

async function loadDemo() {
  const demo = demoData(month.value)
  await repo.save(demo)
  data.value = demo
}

async function reset() {
  await repo.clear()
  data.value = await repo.load()
}
</script>

<template>
  <main class="page">
    <header class="head">
      <h1>Family Dragons</h1>
      <nav class="months">
        <button type="button" aria-label="Mese precedente" @click="month = addMonths(month, -1)">‹</button>
        <span>{{ monthLabel }}</span>
        <button type="button" aria-label="Mese successivo" @click="month = addMonths(month, 1)">›</button>
      </nav>
    </header>

    <p v-if="error" class="alert">{{ error }}</p>

    <section v-else-if="isEmpty" class="empty">
      <p>Nessun dato salvato in questo browser.</p>
      <button type="button" @click="loadDemo">Carica dati di esempio</button>
    </section>

    <template v-else-if="report">
      <dl class="totals">
        <div><dt>Entrate</dt><dd>{{ money(report.income) }}</dd></div>
        <div><dt>Uscite</dt><dd>{{ money(report.expense) }}</dd></div>
        <div><dt>Saldo del mese</dt><dd :class="{ neg: report.net < 0 }">{{ money(report.net) }}</dd></div>
      </dl>

      <p v-if="report.missingRates.length" class="alert">
        Manca il tasso di cambio per: {{ report.missingRates.join(', ') }}. Quei movimenti non sono conteggiati.
      </p>

      <table class="budget">
        <thead>
          <tr><th>Categoria</th><th>Budget</th><th>Speso</th><th>Rimanente</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in report.rows" :key="row.categoryId" :class="{ over: row.over }">
            <td>{{ row.name }}</td>
            <td>{{ money(row.budget) }}</td>
            <td>{{ money(row.spent) }}</td>
            <td>{{ money(row.remaining) }}</td>
          </tr>
          <tr v-if="report.uncategorized">
            <td><em>Senza categoria</em></td><td>—</td><td>{{ money(report.uncategorized) }}</td><td>—</td>
          </tr>
        </tbody>
      </table>

      <section v-if="pending.length">
        <h2>Ricorrenze da registrare</h2>
        <ul>
          <li v-for="p in pending" :key="p.recurringId">{{ p.date }} · {{ p.label }} · {{ money(p.amount) }}</li>
        </ul>
      </section>

      <button type="button" class="link" @click="reset">Cancella i dati di questo browser</button>
    </template>
  </main>
</template>

<style>
body { margin: 0; font-family: system-ui, sans-serif; background: #fff; color: #1d1d1f; }
.page { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
.head { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
h1 { font-size: 1.4rem; margin: 0; }
h2 { font-size: 1.05rem; margin-top: 32px; }
.months { display: flex; align-items: center; gap: 12px; text-transform: capitalize; }
.months button { width: 32px; height: 32px; border: 1px solid #ccc; border-radius: 6px; background: #fff; cursor: pointer; }
.totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 24px 0; }
.totals div { border: 1px solid #e5e5e5; border-radius: 8px; padding: 12px; }
.totals dt { font-size: 0.8rem; color: #666; }
.totals dd { margin: 4px 0 0; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
.neg { color: #b42318; }
.budget { width: 100%; border-collapse: collapse; }
.budget th, .budget td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #eee; }
.budget td:not(:first-child), .budget th:not(:first-child) { text-align: right; font-variant-numeric: tabular-nums; }
.budget tr.over td { color: #b42318; }
.alert { background: #fff4e5; border: 1px solid #f5c27a; padding: 10px 12px; border-radius: 6px; }
.empty { margin-top: 48px; text-align: center; }
.empty button { padding: 10px 16px; border-radius: 6px; border: 1px solid #1d1d1f; background: #1d1d1f; color: #fff; cursor: pointer; }
.link { margin-top: 32px; background: none; border: none; color: #666; text-decoration: underline; cursor: pointer; padding: 0; }
</style>
