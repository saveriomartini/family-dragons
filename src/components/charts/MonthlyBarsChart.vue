<script setup>
// Gli ultimi 24 mesi: spese fisse, abbonamenti e variabili reali, con la linea delle entrate.
import { computed } from 'vue'
import { monthlyTotals } from '../../domain/charts.js'
import EChart from './EChart.vue'
import { C, axisChf, monthLabel, tooltip } from './theme.js'

const props = defineProps({ bundle: { type: Object, required: true } })
const t = computed(() => monthlyTotals(props.bundle, 24))
const option = computed(() => ({
  grid: { left: 48, right: 12, top: 36, bottom: 28 },
  legend: { top: 0, left: 0, itemWidth: 12, textStyle: { color: C.muted, fontSize: 11 } },
  tooltip: { ...tooltip, axisPointer: { type: 'shadow' } },
  xAxis: { type: 'category', data: t.value.months.map(monthLabel), axisLabel: { color: C.muted, fontSize: 10 }, axisTick: { show: false } },
  yAxis: axisChf,
  series: [
    { name: 'Fisse', type: 'bar', stack: 'u', data: t.value.fisse, itemStyle: { color: C.fisse }, barWidth: '60%' },
    { name: 'Abbonamenti', type: 'bar', stack: 'u', data: t.value.abbonamenti, itemStyle: { color: C.abbonamenti } },
    { name: 'Variabili', type: 'bar', stack: 'u', data: t.value.variabili, itemStyle: { color: C.variabili } },
    { name: 'Entrate', type: 'line', data: t.value.entrate, symbol: 'circle', symbolSize: 5, lineStyle: { color: C.entrate, width: 2 }, itemStyle: { color: C.entrate } }
  ]
}))
</script>

<template>
  <EChart :option="option" :height="280" label="Spese fisse, abbonamenti e variabili per mese, con le entrate" />
</template>
