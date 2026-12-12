<script setup>
// Categorie rispetto ai 6 mesi prima: la banda va dal mese più basso al più alto,
// la tacca è la media, il punto è questo mese (rosso se ben sopra la media).
import { computed } from 'vue'
import { categoryBands } from '../../domain/charts.js'
import EChart from './EChart.vue'
import { C, axisChf, chfFull } from './theme.js'

const props = defineProps({ bundle: { type: Object, required: true }, month: { type: String, required: true } })
// rimborsi netti: sotto zero non si disegna
const pos = (v) => (v == null ? v : Math.max(0, v))
const rows = computed(() => categoryBands(props.bundle, props.month).map((r) => ({ ...r, cur0: pos(r.current), min0: pos(r.min), max0: pos(r.max), mean0: pos(r.mean) })))
const option = computed(() => ({
  grid: { left: 8, right: 16, top: 28, bottom: 24, containLabel: true },
  legend: { top: 0, left: 0, itemWidth: 12, textStyle: { color: C.muted, fontSize: 11 }, data: ['Questo mese', 'Media', 'Min–max 6 mesi'] },
  tooltip: {
    trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true,
    formatter: (ps) => {
      const r = rows.value[ps[0].dataIndex]
      return `<b>${r.name}</b><br>questo mese ${chfFull(r.current)}` +
        (r.mean != null ? `<br>media ${chfFull(r.mean)}<br>min ${chfFull(r.min)} · max ${chfFull(r.max)}` : '')
    }
  },
  xAxis: { ...axisChf, position: 'top', min: 0 },
  yAxis: { type: 'category', data: rows.value.map((r) => r.name), axisLabel: { color: C.ink, fontSize: 11, width: 130, overflow: 'truncate' }, axisTick: { show: false }, axisLine: { show: false } },
  series: [
    {
      name: 'Min–max 6 mesi', type: 'custom', itemStyle: { color: C.band },
      data: rows.value.map((r, i) => [i, r.min0 ?? 0, r.max0 ?? 0]),
      renderItem: (params, api) => {
        const lo = api.coord([api.value(1), api.value(0)])
        const hi = api.coord([api.value(2), api.value(0)])
        const h = api.size([0, 1])[1] * 0.5
        return { type: 'rect', shape: { x: lo[0], y: lo[1] - h / 2, width: Math.max(2, hi[0] - lo[0]), height: h, r: 3 }, style: { fill: C.band } }
      }
    },
    { name: 'Media', type: 'scatter', symbol: 'rect', symbolSize: [3, 16], itemStyle: { color: C.muted }, data: rows.value.map((r) => r.mean0) },
    {
      name: 'Questo mese', type: 'scatter', symbolSize: 11,
      data: rows.value.map((r) => ({ value: r.cur0, itemStyle: { color: r.high ? C.neg : C.variabili } })),
      itemStyle: { color: C.variabili }
    }
  ]
}))
const height = computed(() => 60 + rows.value.length * 28)
</script>

<template>
  <EChart v-if="rows.length" :option="option" :height="height" label="Spese variabili per categoria: questo mese rispetto ai 6 mesi prima" />
</template>
