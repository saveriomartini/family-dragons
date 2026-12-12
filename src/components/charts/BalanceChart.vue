<script setup>
// Saldo previsto del conto corrente a gradini, con gli addebiti e gli stipendi attesi.
import { computed } from 'vue'
import { balanceSteps } from '../../domain/charts.js'
import EChart from './EChart.vue'
import { C, axisChf, chfFull } from './theme.js'

const props = defineProps({ bundle: { type: Object, required: true } })
const pts = computed(() => balanceSteps(props.bundle))
const fmt = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
const option = computed(() => ({
  grid: { left: 52, right: 12, top: 16, bottom: 28 },
  tooltip: {
    trigger: 'item', confine: true,
    formatter: (p) => {
      const x = pts.value[p.dataIndex]
      const delta = x.importo != null ? `<br>${x.tipo === 'entrata' ? '+' : '−'}${chfFull(x.importo)}` : ''
      return `${fmt(x.date)} · ${x.label}${delta}<br>saldo <b>${chfFull(x.value)}</b>`
    }
  },
  xAxis: { type: 'time', splitNumber: 4, axisLabel: { color: C.muted, formatter: '{dd}.{MM}', hideOverlap: true }, splitLine: { show: false } },
  yAxis: axisChf,
  series: [{
    type: 'line', step: 'end',
    data: pts.value.map((x) => ({
      value: [x.date, x.value],
      itemStyle: { color: x.tipo === 'entrata' ? C.variabili : x.value < 0 ? C.neg : C.fisse }
    })),
    symbol: 'circle', symbolSize: 7,
    lineStyle: { color: C.fisse, width: 2 },
    areaStyle: { color: 'rgba(91,113,137,0.08)' },
    markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: C.neg, type: 'dashed' }, data: [{ yAxis: 0 }] }
  }]
}))
</script>

<template>
  <EChart v-if="pts.length > 1" :option="option" :height="240" label="Saldo previsto del conto corrente dopo ogni addebito automatico e stipendio" />
</template>
