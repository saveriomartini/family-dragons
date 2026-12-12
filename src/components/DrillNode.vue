<script setup>
// Una riga dello zoom: gruppo → categoria → esercente → movimenti.
import { ref } from 'vue'
import { formatAmount } from '../domain/money.js'

const props = defineProps({
  node: { type: Object, required: true },
  level: { type: Number, default: 0 },
  share: { type: Number, default: null }
})

const open = ref(false)
const money = (c) => formatAmount(c)
const pct = (n) => {
  // percentuale solo tra due spese (con rimborsi o valori negativi non ha senso)
  if (n.media == null || n.media <= 0 || n.total < 0) return ''
  const p = Math.round(((n.total - n.media) / n.media) * 100)
  return `${p > 0 ? '+' : ''}${p}%`
}
const hasChildren = props.node.children.length > 0 || props.node.items.length > 0
</script>

<template>
  <li class="drill" :class="`level-${level}`">
    <button type="button" class="drill-row" :aria-expanded="open" :disabled="!hasChildren" @click="open = !open">
      <span class="chevron" aria-hidden="true">{{ hasChildren ? (open ? '▾' : '▸') : '' }}</span>
      <span class="drill-label">{{ node.label }}</span>
      <span v-if="share != null" class="drill-bar" aria-hidden="true"><span :style="{ width: `${Math.max(2, Math.min(100, share * 100))}%` }" /></span>
      <span class="drill-amount" :class="{ ok: node.total < 0 }">
        {{ money(node.total) }}
        <span v-if="node.media != null" class="cmp" :class="{ high: node.alto || node.nuovo }">
          <template v-if="node.nuovo">nuovo</template>
          <template v-else>media {{ money(node.media) }}<template v-if="pct(node)"> · {{ pct(node) }}</template></template>
          <template v-if="node.annoScorso != null"> · anno scorso {{ money(node.annoScorso) }}</template>
        </span>
      </span>
    </button>
    <ul v-if="open && node.children.length" class="drill-list">
      <DrillNode v-for="child in node.children" :key="child.key" :node="child" :level="level + 1" />
    </ul>
    <ul v-else-if="open && node.items.length" class="drill-list items">
      <li v-for="t in node.items" :key="t.id" class="item">
        <span class="muted">{{ t.data.slice(8, 10) }}.{{ t.data.slice(5, 7) }}</span>
        <span class="item-text">{{ t.esercente }}<em v-if="t.in_sospeso" class="muted"> · in sospeso</em></span>
        <span class="drill-amount" :class="{ ok: t.importo > 0 }">{{ money(-t.importo) }}</span>
      </li>
    </ul>
  </li>
</template>
