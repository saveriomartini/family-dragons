<script setup>
// «Esplora»: zoom libero su un periodo, gruppo → categoria → esercente → movimenti.
import { computed, ref } from 'vue'
import { addMonths } from '../domain/dates.js'
import { comparedDrilldown, monthOfKey, periodMovements } from '../domain/view.js'
import { formatAmount } from '../domain/money.js'
import DrillNode from './DrillNode.vue'
import MonthlyBarsChart from './charts/MonthlyBarsChart.vue'
import TreemapChart from './charts/TreemapChart.vue'
import { treemapNodes } from '../domain/charts.js'

const props = defineProps({ bundle: { type: Object, required: true } })
const money = (c) => formatAmount(c)
const n = ref(3)
const natura = ref(null)
const month = computed(() => monthOfKey(props.bundle.meta.mese_corrente))
const moves = computed(() => periodMovements(props.bundle, month.value, n.value, { natura: natura.value }))
const periodMonths = computed(() => Array.from({ length: n.value }, (_, i) => addMonths(month.value, -(n.value - 1 - i))))
const compared = computed(() => comparedDrilldown(props.bundle, periodMonths.value,
  (m) => m.natura !== 'entrata' && (!natura.value || m.natura === natura.value)))
const tree = computed(() => compared.value.tree)
const map = computed(() => treemapNodes(tree.value))
const total = computed(() => tree.value.reduce((s, g) => s + g.total, 0))
const maxGroup = computed(() => Math.max(1, ...tree.value.map((g) => g.total)))
</script>

<template>
  <section>
    <h2>Gli ultimi 24 mesi</h2>
    <MonthlyBarsChart :bundle="bundle" />

    <h2>Un periodo nel dettaglio</h2>
    <div class="row-actions">
      <div class="segmented" role="group" aria-label="Periodo">
        <button v-for="k in [1, 3, 6, 12]" :key="k" type="button" :class="{ active: n === k }" @click="n = k">
          {{ k === 1 ? 'Questo mese' : `${k} mesi` }}
        </button>
      </div>
      <div class="segmented" role="group" aria-label="Tipo di spesa">
        <button type="button" :class="{ active: natura === null }" @click="natura = null">Tutte</button>
        <button type="button" :class="{ active: natura === 'variabile' }" @click="natura = 'variabile'">Variabili</button>
        <button type="button" :class="{ active: natura === 'obbligatoria' }" @click="natura = 'obbligatoria'">Fisse</button>
        <button type="button" :class="{ active: natura === 'abbonamento' }" @click="natura = 'abbonamento'">Abbonamenti</button>
      </div>
    </div>
    <p class="muted small">
      {{ moves.length }} movimenti · totale {{ money(total) }}<template v-if="n > 1"> · {{ money(Math.round(total / n)) }} al mese</template>
    </p>
    <p class="muted small">
      «media»: quanto si spendeva in media nei {{ compared.before }} mesi prima del periodo, per la stessa durata<template v-if="compared.fraction < 1"> (il mese in corso conta per la parte già passata)</template>.
    </p>
    <TreemapChart :nodes="map" label="Dove vanno i soldi nel periodo: gruppo, categoria, esercente" :height="340" :depth="1" />
    <ul class="drill-list root">
      <DrillNode v-for="g in tree" :key="g.key" :node="g" :share="g.total / maxGroup" />
    </ul>
  </section>
</template>
