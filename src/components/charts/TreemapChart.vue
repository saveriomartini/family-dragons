<script setup>
// Treemap generico: la superficie è l'importo; un tocco entra nel livello sotto.
import { computed } from 'vue'
import EChart from './EChart.vue'
import { C, chfFull } from './theme.js'

const props = defineProps({
  nodes: { type: Array, required: true },
  label: { type: String, required: true },
  height: { type: Number, default: 320 },
  // livelli mostrati insieme: 1 = solo il primo, gli altri si aprono con un tocco
  depth: { type: Number, default: null }
})
const PALETTE = ['#5b7189', '#6f9a74', '#9a82b8', '#c08a5b', '#5f9ea0', '#b56576', '#8d8d6b', '#6d7fcc', '#a3a380', '#7d8597']
const option = computed(() => ({
  tooltip: { confine: true, formatter: (p) => `${p.treePathInfo.slice(1).map((x) => x.name).join(' › ')}<br><b>${chfFull(p.value)}</b>` },
  series: [{
    type: 'treemap',
    data: props.nodes.map((n, i) => ({ ...n, itemStyle: { color: PALETTE[i % PALETTE.length] } })),
    roam: false,
    nodeClick: 'zoomToNode',
    left: 0, right: 0, top: 0, height: '88%',
    ...(props.depth ? { leafDepth: props.depth } : {}),
    breadcrumb: { show: true, bottom: 0, itemStyle: { color: '#f4f4f6', textStyle: { color: C.ink } } },
    label: { show: true, formatter: (p) => `${p.name}\n${chfFull(p.value)}`, fontSize: 11, overflow: 'truncate' },
    upperLabel: { show: true, height: 20, color: '#fff', fontSize: 11 },
    levels: [
      { itemStyle: { borderColor: '#fff', borderWidth: 2, gapWidth: 2 } },
      { colorSaturation: [0.35, 0.6], itemStyle: { borderColorSaturation: 0.7, gapWidth: 1, borderWidth: 1 } },
      { colorSaturation: [0.3, 0.5], itemStyle: { gapWidth: 1 } }
    ]
  }]
}))
</script>

<template>
  <EChart v-if="nodes.length" :option="option" :height="height" :label="label" />
</template>
