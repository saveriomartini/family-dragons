<script setup>
// Una riga dello zoom: gruppo → categoria → esercente → movimenti.
import { ref } from 'vue'
import { formatAmount } from '../domain/money.js'

const props = defineProps({
  node: { type: Object, required: true },
  level: { type: Number, default: 0 },
  currency: { type: String, default: 'CHF' },
  share: { type: Number, default: null }
})

const open = ref(false)
const money = (c) => formatAmount(c, props.currency)
const hasChildren = props.node.children.length > 0 || props.node.items.length > 0
</script>

<template>
  <li class="drill" :class="`level-${level}`">
    <button type="button" class="drill-row" :aria-expanded="open" :disabled="!hasChildren" @click="open = !open">
      <span class="chevron" aria-hidden="true">{{ hasChildren ? (open ? '▾' : '▸') : '' }}</span>
      <span class="drill-label">{{ node.label }}</span>
      <span v-if="share != null" class="drill-bar" aria-hidden="true"><span :style="{ width: `${Math.max(2, Math.min(100, share * 100))}%` }" /></span>
      <span class="drill-amount" :class="{ ok: node.total < 0 }">{{ money(node.total) }}</span>
    </button>
    <ul v-if="open && node.children.length" class="drill-list">
      <DrillNode v-for="child in node.children" :key="child.key" :node="child" :level="level + 1" :currency="currency" />
    </ul>
    <ul v-else-if="open && node.items.length" class="drill-list items">
      <li v-for="t in node.items" :key="t.id" class="item">
        <span class="muted">{{ t.date.slice(8, 10) }}.{{ t.date.slice(5, 7) }}</span>
        <span class="item-text">{{ t.description?.split('|')[0] || t.merchant }}<em v-if="t.pending" class="muted"> · in sospeso</em></span>
        <span class="drill-amount" :class="{ ok: t.kind === 'income' }">{{ t.kind === 'income' ? '−' : '' }}{{ money(t.amount) }}</span>
      </li>
    </ul>
  </li>
</template>
