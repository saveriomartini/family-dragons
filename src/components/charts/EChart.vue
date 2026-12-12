<script setup>
// Contenitore dei grafici: registra solo i moduli di ECharts usati (il pacchetto resta leggero).
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, CustomChart, LineChart, ScatterChart, TreemapChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import VChart from 'vue-echarts'

use([CanvasRenderer, BarChart, CustomChart, LineChart, ScatterChart, TreemapChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent])

defineOptions({ inheritAttrs: false })

defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 280 },
  label: { type: String, required: true }
})
</script>

<template>
  <figure class="chart" :style="{ height: `${height}px` }" role="img" :aria-label="label">
    <VChart :option="option" autoresize v-bind="$attrs" />
  </figure>
</template>
