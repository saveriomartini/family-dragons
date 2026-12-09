<script setup>
// «Questo mese»: quanto resta per le spese variabili, e dove sono andati i soldi.
import { computed, ref } from 'vue'
import { monthPlan, drilldown, upcomingRenewals } from '../domain/commitments.js'
import { addMonths, currentMonth } from '../domain/dates.js'
import { formatAmount } from '../domain/money.js'
import DrillNode from './DrillNode.vue'

const props = defineProps({
  data: { type: Object, required: true }
})

const today = new Date().toISOString().slice(0, 10)
const month = ref(currentMonth())
const currency = computed(() => props.data.baseCurrency)
const money = (c) => formatAmount(c, currency.value)

const plan = computed(() => monthPlan(props.data, month.value, {
  incomeCategoryIds: props.data.settings?.incomeCategoryIds,
  today
}))
const tree = computed(() => drilldown(props.data, plan.value.variable))
const maxGroup = computed(() => Math.max(1, ...tree.value.map((g) => g.total)))
const hasCommitments = computed(() => (props.data.commitments ?? []).length > 0)
const soon = computed(() => upcomingRenewals(props.data, today, 2).filter((r) => r.deadline && r.deadline >= today))
const showFixed = ref(false)

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('it-CH', { month: 'long', year: 'numeric' })
})
const isCurrent = computed(() => month.value === currentMonth())
const usedShare = computed(() => {
  const p = plan.value
  return p.available > 0 ? Math.min(1, Math.max(0, p.variableSpent / p.available)) : 1
})
</script>

<template>
  <section>
    <nav class="month-nav">
      <button type="button" class="btn secondary" aria-label="Mese precedente" @click="month = addMonths(month, -1)">‹</button>
      <strong>{{ monthLabel }}</strong>
      <button type="button" class="btn secondary" aria-label="Mese successivo" @click="month = addMonths(month, 1)">›</button>
    </nav>

    <p v-if="!hasCommitments" class="alert">
      Nessuna spesa fissa definita: carica il file di configurazione nella scheda Importa.
    </p>

    <div class="hero" :class="{ negative: plan.remaining < 0 }">
      <div class="hero-label">{{ isCurrent ? 'Resta per le spese variabili' : 'Rimasto per le spese variabili' }}</div>
      <div class="hero-value">{{ money(plan.remaining) }}</div>
      <div v-if="plan.pace && plan.pace.daysLeft > 0" class="hero-sub">
        {{ plan.pace.daysLeft }} giorni · circa {{ money(plan.pace.perDay) }} al giorno
      </div>
      <div class="meter" aria-hidden="true"><span :style="{ width: `${usedShare * 100}%` }" /></div>
      <div class="hero-sub">
        Speso {{ money(plan.variableSpent) }} di {{ money(plan.available) }} disponibili
      </div>
    </div>

    <div v-if="plan.pace" class="pace" :class="plan.pace.lastWeek > plan.pace.weeklyTarget ? 'neg' : 'ok'">
      Ultimi 7 giorni: {{ money(plan.pace.lastWeek) }} · ritmo per chiudere in pari: {{ money(plan.pace.weeklyTarget) }} a settimana
    </div>

    <p v-for="r in soon" :key="r.commitment.id + r.date" class="alert">
      Entro il {{ r.deadline.split('-').reverse().join('.') }}: decidere se tenere {{ r.label }} (rinnovo il {{ r.date.split('-').reverse().join('.') }}).
    </p>

    <h2>Il conto del mese</h2>
    <table class="ledger">
      <tbody>
        <tr>
          <td>Entrate {{ plan.income.actual >= plan.income.expected ? 'reali' : 'previste' }}</td>
          <td class="num">{{ money(plan.income.used) }}</td>
        </tr>
        <tr v-if="plan.income.actual < plan.income.expected" class="muted small">
          <td>già arrivate</td><td class="num">{{ money(plan.income.actual) }}</td>
        </tr>
        <tr>
          <td>
            <button type="button" class="link" @click="showFixed = !showFixed">Spese fisse obbligatorie</button>
          </td>
          <td class="num">−{{ money(plan.mandatoryTotal) }}</td>
        </tr>
        <tr v-for="c in showFixed ? plan.mandatory : []" :key="c.id" class="sub">
          <td>{{ c.name }}<span v-if="c.frequency !== 'monthly'" class="muted"> · quota {{ c.frequency === 'quarterly' ? '1/3' : c.frequency === 'yearly' ? '1/12' : 'media' }}</span></td>
          <td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr>
          <td>
            <button type="button" class="link" @click="showFixed = !showFixed">Abbonamenti</button>
          </td>
          <td class="num">−{{ money(plan.subscriptionsTotal) }}</td>
        </tr>
        <tr v-for="c in showFixed ? plan.subscriptions : []" :key="c.id" class="sub">
          <td>{{ c.name }}</td><td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr class="total"><td>Disponibile per le variabili</td><td class="num">{{ money(plan.available) }}</td></tr>
        <tr><td>Spese variabili</td><td class="num">−{{ money(plan.variableSpent) }}</td></tr>
        <tr class="total" :class="{ neg: plan.remaining < 0 }"><td>Resta</td><td class="num">{{ money(plan.remaining) }}</td></tr>
      </tbody>
    </table>

    <h2>Dove vanno le spese variabili</h2>
    <p class="muted small">Tocca una riga per scendere: gruppo → categoria → esercente → movimenti.</p>
    <ul class="drill-list root">
      <DrillNode v-for="g in tree" :key="g.key" :node="g" :currency="currency" :share="g.total / maxGroup" />
    </ul>
    <p v-if="!tree.length" class="muted">Nessuna spesa variabile in questo mese.</p>
  </section>
</template>
