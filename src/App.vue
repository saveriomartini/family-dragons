<script setup>
import { onMounted, ref } from 'vue'
import { createStore } from './data/store.js'
import { demoBundle } from './data/demo.js'
import { reconcile, setDecision } from './data/decisions.js'
import MonthView from './components/MonthView.vue'
import CalendarView from './components/CalendarView.vue'
import SubscriptionsView from './components/SubscriptionsView.vue'
import DeadlinesView from './components/DeadlinesView.vue'
import ExploreView from './components/ExploreView.vue'
import DataView from './components/DataView.vue'

const store = createStore()
const bundle = ref(null)
const pending = ref({})
const tab = ref('month')
const error = ref('')
const today = new Date().toISOString().slice(0, 10)

const TABS = [
  ['month', 'Questo mese'], ['calendar', 'Calendario'], ['subs', 'Abbonamenti'],
  ['deadlines', 'Scadenze'], ['explore', 'Esplora'], ['data', 'Dati']
]

onMounted(async () => {
  try {
    bundle.value = await store.get('bundle')
    pending.value = (await store.get('decisioni')) ?? {}
    // I dati della versione precedente dell'app (import dei CSV) non servono più.
    await store.del('family')
    globalThis.localStorage?.removeItem('family-dragons:v1')
    if (!bundle.value) tab.value = 'data'
  } catch (e) {
    error.value = e.message
  }
})

async function loaded(b) {
  bundle.value = b
  pending.value = reconcile(pending.value, b.voci)
  await store.set('bundle', b)
  await store.set('decisioni', pending.value)
  tab.value = 'month'
}

async function decide(voce, decisione) {
  pending.value = setDecision(pending.value, voce, decisione)
  await store.set('decisioni', pending.value)
}

async function clear() {
  await store.del('bundle')
  await store.del('decisioni')
  bundle.value = null
  pending.value = {}
}
</script>

<template>
  <main class="page">
    <h1>Family Dragons</h1>
    <nav class="tabs">
      <button
        v-for="[id, label] in TABS" :key="id" type="button"
        :class="{ active: tab === id }" :disabled="!bundle && id !== 'data'" @click="tab = id"
      >
        {{ label }}
      </button>
    </nav>

    <p v-if="error" class="alert">{{ error }}</p>

    <template v-if="bundle && tab !== 'data'">
      <MonthView v-if="tab === 'month'" :bundle="bundle" :today="today" />
      <CalendarView v-else-if="tab === 'calendar'" :bundle="bundle" />
      <SubscriptionsView v-else-if="tab === 'subs'" :bundle="bundle" :pending="pending" @decide="decide" />
      <DeadlinesView v-else-if="tab === 'deadlines'" :bundle="bundle" :today="today" />
      <ExploreView v-else-if="tab === 'explore'" :bundle="bundle" />
    </template>
    <DataView
      v-else :bundle="bundle" :pending="pending"
      @loaded="loaded" @demo="loaded(demoBundle(today))" @clear="clear"
    />
  </main>
</template>
