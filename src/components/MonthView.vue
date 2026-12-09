<script setup>
import { computed, ref } from 'vue'
import { monthlyReport } from '../domain/budget.js'
import { recurringForMonth } from '../domain/recurring.js'
import { accountBalance } from '../domain/balances.js'
import { addMonths, currentMonth } from '../domain/dates.js'
import { formatAmount } from '../domain/money.js'

const props = defineProps({
  data: { type: Object, required: true }
})

const latestMonth = computed(() => {
  const last = props.data.transactions.at(-1)
  return last ? last.date.slice(0, 7) : currentMonth()
})
const month = ref(null)
const shownMonth = computed(() => month.value ?? latestMonth.value)

const report = computed(() => monthlyReport(props.data, shownMonth.value))
const money = (cents) => (cents == null ? '—' : formatAmount(cents, report.value.currency))
const monthLabel = computed(() => {
  const [y, m] = shownMonth.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('it-CH', { month: 'long', year: 'numeric' })
})

// Righe di spesa raggruppate, solo quelle con movimenti o budget.
const groups = computed(() => {
  const out = new Map()
  for (const r of report.value.rows) {
    if (!r.spent && !r.budget) continue
    const g = r.group ?? 'Altro'
    if (!out.has(g)) out.set(g, { name: g, total: 0, rows: [] })
    out.get(g).rows.push(r)
    out.get(g).total += r.spent
  }
  return [...out.values()].sort((a, b) => b.total - a.total)
})
const incomes = computed(() => report.value.incomeRows.filter((r) => r.amount))
const uncategorizedCount = computed(() =>
  props.data.transactions.filter((t) => t.kind !== 'transfer' && !t.categoryId && t.date.startsWith(shownMonth.value)).length
)
const pending = computed(() => recurringForMonth(props.data, shownMonth.value).filter((r) => !r.transactionId))
const bankAccounts = computed(() =>
  props.data.accounts.filter((a) => a.type !== 'card').map((a) => ({ ...a, balance: accountBalance(props.data, a.id) }))
)
</script>

<template>
  <section>
    <nav class="row-actions">
      <button type="button" class="btn secondary" aria-label="Mese precedente" @click="month = addMonths(shownMonth, -1)">‹</button>
      <strong style="text-transform: capitalize; min-width: 10em; text-align: center">{{ monthLabel }}</strong>
      <button type="button" class="btn secondary" aria-label="Mese successivo" @click="month = addMonths(shownMonth, 1)">›</button>
    </nav>

    <div class="cards">
      <div class="card"><div class="label">Entrate</div><div class="value">{{ money(report.income) }}</div></div>
      <div class="card"><div class="label">Uscite</div><div class="value">{{ money(report.expense) }}</div></div>
      <div class="card"><div class="label">Saldo del mese</div><div class="value" :class="report.net < 0 ? 'neg' : 'ok'">{{ money(report.net) }}</div></div>
    </div>

    <p v-if="report.missingRates.length" class="alert">
      Manca il tasso di cambio per: {{ report.missingRates.join(', ') }}. Quei movimenti non sono conteggiati.
    </p>
    <p v-if="uncategorizedCount" class="alert">
      {{ uncategorizedCount }} movimenti di questo mese sono senza categoria ({{ money(report.uncategorized) }}).
    </p>

    <h2>Uscite</h2>
    <table>
      <thead>
        <tr><th>Categoria</th><th class="num">Budget</th><th class="num">Speso</th><th class="num">Rimanente</th></tr>
      </thead>
      <tbody>
        <template v-for="g in groups" :key="g.name">
          <tr class="group"><td>{{ g.name }}</td><td /><td class="num">{{ money(g.total) }}</td><td /></tr>
          <tr v-for="row in g.rows" :key="row.categoryId" :class="{ neg: row.over }">
            <td>{{ row.name }}</td>
            <td class="num">{{ money(row.budget) }}</td>
            <td class="num">{{ money(row.spent) }}</td>
            <td class="num">{{ money(row.remaining) }}</td>
          </tr>
        </template>
        <tr v-if="report.uncategorized">
          <td><em>Senza categoria</em></td><td class="num">—</td><td class="num">{{ money(report.uncategorized) }}</td><td class="num">—</td>
        </tr>
      </tbody>
    </table>

    <template v-if="incomes.length">
      <h2>Entrate</h2>
      <table>
        <tbody>
          <tr v-for="r in incomes" :key="r.categoryId"><td>{{ r.name }}</td><td class="num">{{ money(r.amount) }}</td></tr>
        </tbody>
      </table>
    </template>

    <template v-if="pending.length">
      <h2>Ricorrenze da registrare</h2>
      <ul>
        <li v-for="p in pending" :key="p.recurringId">{{ p.date }} · {{ p.label }} · {{ money(p.amount) }}</li>
      </ul>
    </template>

    <template v-if="bankAccounts.length">
      <h2>Saldi dei conti</h2>
      <table>
        <tbody>
          <tr v-for="a in bankAccounts" :key="a.id"><td>{{ a.name }}</td><td class="num">{{ formatAmount(a.balance, a.currency) }}</td></tr>
        </tbody>
      </table>
    </template>
  </section>
</template>
