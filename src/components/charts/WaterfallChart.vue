<script setup>
// La cascata come waterfall: le entrate scendono livello per livello fino a quello che resta.
import { computed } from 'vue'
import { waterfall } from '../../domain/charts.js'
import EChart from './EChart.vue'
import { C, axisChf, chfFull } from './theme.js'

const props = defineProps({ bundle: { type: Object, required: true }, month: { type: String, required: true } })
const emit = defineEmits(['select'])
const data = computed(() => waterfall(props.bundle, props.month))
const COLOR = { entrate: C.ink, coperto: C.fisse, scoperto: C.neg, resta: C.variabili, manca: C.neg }

const option = computed(() => ({
  grid: { left: 48, right: 12, top: 12, bottom: 28 },
  tooltip: {
    trigger: 'item', confine: true,
    formatter: (p) => {
      const s = data.value.steps[p.dataIndex]
      return `${s.label ? `${s.name} · ${s.label}` : s.name}<br><b>${chfFull(s.value)}</b>${s.kind === 'scoperto' ? '<br>non coperto' : ''}`
    }
  },
  xAxis: { type: 'category', data: data.value.steps.map((s) => s.name), axisLabel: { color: C.muted, interval: 0, fontSize: 11 }, axisTick: { show: false } },
  yAxis: axisChf,
  series: [{
    type: 'custom',
    data: data.value.steps.map((s, i) => [i, s.base, s.base + s.value]),
    encode: { x: 0, y: [1, 2] },
    renderItem: (params, api) => {
      const i = api.value(0)
      const lo = api.coord([i, api.value(1)])
      const hi = api.coord([i, api.value(2)])
      const w = api.size([1, 0])[0] * 0.62
      const s = data.value.steps[i]
      return {
        type: 'rect',
        shape: { x: lo[0] - w / 2, y: hi[1], width: w, height: Math.max(1, lo[1] - hi[1]) },
        style: { fill: COLOR[s.kind] }
      }
    },
    markLine: { silent: true, symbol: 'none', lineStyle: { color: C.muted, type: 'solid', width: 1 }, label: { show: false }, data: [{ yAxis: 0 }] }
  }]
}))
</script>

<template>
  <EChart :option="option" :height="260" label="Waterfall: entrate del mese meno ogni livello di priorità" @click="(p) => emit('select', data.steps[p.dataIndex]?.name)" />
</template>
