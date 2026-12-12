<script setup>
// Il mese giorno per giorno: spese variabili cumulate, mese medio e disponibile.
import { computed } from 'vue'
import { cumulativeMonth } from '../../domain/charts.js'
import EChart from './EChart.vue'
import { C, axisChf, tooltip } from './theme.js'

const props = defineProps({ bundle: { type: Object, required: true }, month: { type: String, required: true } })
const data = computed(() => cumulativeMonth(props.bundle, props.month))
const option = computed(() => ({
  grid: { left: 48, right: 12, top: 36, bottom: 28 },
  legend: { top: 0, left: 0, itemWidth: 14, textStyle: { color: C.muted, fontSize: 11 } },
  tooltip: { ...tooltip, axisPointer: { type: 'line' } },
  xAxis: { type: 'category', data: data.value.days, boundaryGap: false, axisLabel: { color: C.muted, interval: 4 }, axisTick: { show: false } },
  yAxis: axisChf,
  series: [
    { name: 'Disponibile', type: 'line', data: data.value.budget, symbol: 'none', lineStyle: { color: C.muted, type: 'dashed', width: 1 }, itemStyle: { color: C.muted } },
    ...(data.value.months ? [{ name: `Mese medio (${data.value.months} mesi)`, type: 'line', data: data.value.average, symbol: 'none', lineStyle: { color: C.band, width: 3 }, itemStyle: { color: '#c9ced3' } }] : []),
    { name: 'Speso', type: 'line', step: false, data: data.value.actual, symbol: 'none', lineStyle: { color: C.variabili, width: 3 }, itemStyle: { color: C.variabili }, areaStyle: { color: 'rgba(111,154,116,0.12)' } }
  ]
}))
</script>

<template>
  <EChart :option="option" :height="240" label="Spese variabili cumulate nel mese rispetto al disponibile e a un mese medio" />
</template>
