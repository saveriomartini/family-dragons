<script setup>
// «Questo mese»: quanto resta, la cascata delle priorità e dove vanno le spese variabili.
import { computed, ref, watch } from 'vue'
import { cascadeFor, drilldown, fixedFor, months, monthOfKey, pace, planFor, upcomingRenewals, variableFor } from '../domain/view.js'
import { formatAmount } from '../domain/money.js'
import DrillNode from './DrillNode.vue'

const props = defineProps({
  bundle: { type: Object, required: true },
  today: { type: String, required: true }
})

const money = (c) => formatAmount(c)
const all = computed(() => months(props.bundle))
const month = ref(monthOfKey(props.bundle.meta.mese_corrente))
watch(() => props.bundle, (b) => { month.value = monthOfKey(b.meta.mese_corrente) })
const idx = computed(() => all.value.indexOf(month.value))

const plan = computed(() => planFor(props.bundle, month.value))
const cascade = computed(() => cascadeFor(props.bundle, month.value))
const fixed = computed(() => fixedFor(props.bundle, month.value))
const tree = computed(() => drilldown(props.bundle, variableFor(props.bundle, month.value)))
const maxGroup = computed(() => Math.max(1, ...tree.value.map((g) => g.total)))
const rhythm = computed(() => pace(props.bundle, month.value, props.today))
const soon = computed(() => upcomingRenewals(props.bundle, props.today, 2).filter((r) => r.deadline && r.deadline >= props.today))
const isCurrent = computed(() => month.value === monthOfKey(props.bundle.meta.mese_corrente))
const showFixed = ref(false)

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('it-CH', { month: 'long', year: 'numeric' })
})
const usedShare = computed(() => {
  const p = plan.value
  return p && p.disponibile > 0 ? Math.min(1, Math.max(0, p.variabili / p.disponibile)) : 1
})
const maxCum = computed(() => Math.max(1, plan.value?.entrate_usate ?? 0, ...cascade.value.levels.map((l) => l.cumulato ?? 0)))
const fmt = (d) => d.split('-').reverse().join('.')
</script>

<template>
  <section v-if="plan">
    <nav class="month-nav">
      <button type="button" class="btn secondary" aria-label="Mese precedente" :disabled="idx <= 0" @click="month = all[idx - 1]">‹</button>
      <strong>{{ monthLabel }}</strong>
      <button type="button" class="btn secondary" aria-label="Mese successivo" :disabled="idx >= all.length - 1" @click="month = all[idx + 1]">›</button>
    </nav>

    <div class="hero" :class="{ negative: plan.resta < 0 }">
      <div class="hero-label">{{ isCurrent ? 'Resta per le spese variabili' : 'Rimasto per le spese variabili' }}</div>
      <div class="hero-value">{{ money(plan.resta) }}</div>
      <div v-if="rhythm && rhythm.daysLeft > 0" class="hero-sub">
        {{ rhythm.daysLeft }} giorni · circa {{ money(rhythm.perDay) }} al giorno
      </div>
      <div class="meter" aria-hidden="true"><span :style="{ width: `${usedShare * 100}%` }" /></div>
      <div class="hero-sub">Speso {{ money(plan.variabili) }} di {{ money(plan.disponibile) }} disponibili</div>
    </div>

    <p v-for="r in soon" :key="r.voce + r.date" class="alert">
      Entro il {{ fmt(r.deadline) }}: decidere se tenere {{ r.label }} (rinnovo il {{ fmt(r.date) }}).
    </p>

    <h2>La cascata del mese</h2>
    <p class="muted small">
      Le entrate ({{ money(plan.entrate_usate) }}) coprono le priorità in ordine.
      <template v-if="cascade.firstUncovered">Dal livello {{ cascade.firstUncovered.priorita }} in giù non bastano.</template>
      <template v-else>Questo mese bastano per tutti i livelli.</template>
    </p>
    <ol class="cascade">
      <li v-for="l in cascade.levels" :key="l.priorita" :class="{ uncovered: !l.coperto }">
        <span class="code">{{ l.priorita }}</span>
        <span class="name">
          {{ l.nome }}
          <span v-if="l.attese_variabili || l.speso_variabili" class="muted small">
            · speso {{ money(l.speso_variabili) }}<template v-if="l.attese_variabili"> su {{ money(l.attese_variabili) }} attesi</template>
          </span>
        </span>
        <span class="amount">{{ money(l.impegno) }}</span>
        <span class="state">{{ l.coperto ? '✓' : `manca ${money(l.scoperto)}` }}</span>
        <span class="track" aria-hidden="true">
          <span class="fill" :style="{ left: `${((l.cumulato - l.impegno) / maxCum) * 100}%`, width: `${(l.impegno / maxCum) * 100}%` }" />
          <span class="income" :style="{ left: `${(plan.entrate_usate / maxCum) * 100}%` }" />
        </span>
      </li>
    </ol>
    <p v-if="cascade.outside" class="pace">
      <strong>{{ cascade.outside.nome }}</strong> (imposte): {{ money(cascade.outside.impegno) }} al mese.
      Dopo tutti i livelli restano {{ money(cascade.outside.accantonabile) }} da poter accantonare.
    </p>

    <h2>Il conto del mese</h2>
    <table class="ledger">
      <tbody>
        <tr>
          <td>Entrate {{ plan.entrate_reali >= plan.entrate_previste ? 'reali' : 'previste' }}</td>
          <td class="num">{{ money(plan.entrate_usate) }}</td>
        </tr>
        <tr v-if="plan.entrate_reali < plan.entrate_previste" class="muted small">
          <td>già arrivate</td><td class="num">{{ money(plan.entrate_reali) }}</td>
        </tr>
        <tr>
          <td><button type="button" class="link" @click="showFixed = !showFixed">Spese fisse obbligatorie</button></td>
          <td class="num">−{{ money(plan.fisse) }}</td>
        </tr>
        <tr v-for="c in showFixed ? fixed.mandatory : []" :key="c.id" class="sub">
          <td>{{ c.nome }}<span v-if="c.frequenza !== 'mensile'" class="muted"> · quota {{ c.frequenza === 'trimestrale' ? '1/3' : c.frequenza === 'annuale' ? '1/12' : 'media' }}</span></td>
          <td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr>
          <td><button type="button" class="link" @click="showFixed = !showFixed">Abbonamenti</button></td>
          <td class="num">−{{ money(plan.abbonamenti) }}</td>
        </tr>
        <tr v-for="c in showFixed ? fixed.subscriptions : []" :key="c.id" class="sub">
          <td>{{ c.nome }}</td><td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr class="total"><td>Disponibile per le variabili</td><td class="num">{{ money(plan.disponibile) }}</td></tr>
        <tr><td>Spese variabili</td><td class="num">−{{ money(plan.variabili) }}</td></tr>
        <tr class="total" :class="{ neg: plan.resta < 0 }"><td>Resta</td><td class="num">{{ money(plan.resta) }}</td></tr>
      </tbody>
    </table>

    <h2>Dove vanno le spese variabili</h2>
    <p class="muted small">Tocca una riga per scendere: gruppo → categoria → esercente → movimenti.</p>
    <ul class="drill-list root">
      <DrillNode v-for="g in tree" :key="g.key" :node="g" :share="g.total / maxGroup" />
    </ul>
    <p v-if="!tree.length" class="muted">Nessuna spesa variabile in questo mese.</p>
  </section>
</template>
