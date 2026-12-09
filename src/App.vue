<script setup>
import { onMounted, ref } from 'vue'
import { createBrowserRepository } from './data/repository.js'
import MonthView from './components/MonthView.vue'
import SubscriptionsView from './components/SubscriptionsView.vue'
import DeadlinesView from './components/DeadlinesView.vue'
import ImportView from './components/ImportView.vue'
import DataView from './components/DataView.vue'

const repo = createBrowserRepository()
const data = ref(null)
const tab = ref('month')
const error = ref('')

onMounted(async () => {
  try {
    data.value = await repo.load()
    if (!data.value.transactions.length) tab.value = 'import'
  } catch (e) {
    error.value = e.message
  }
})

async function save(next) {
  try {
    await repo.save(JSON.parse(JSON.stringify(next)))
    data.value = next
    error.value = ''
  } catch (e) {
    error.value = e.message
  }
}

async function clear() {
  await repo.clear()
  data.value = await repo.load()
}
</script>

<template>
  <main class="page">
    <h1>Family Dragons</h1>
    <nav class="tabs">
      <button type="button" :class="{ active: tab === 'month' }" @click="tab = 'month'">Questo mese</button>
      <button type="button" :class="{ active: tab === 'subs' }" @click="tab = 'subs'">Abbonamenti</button>
      <button type="button" :class="{ active: tab === 'deadlines' }" @click="tab = 'deadlines'">Scadenze</button>
      <button type="button" :class="{ active: tab === 'import' }" @click="tab = 'import'">Importa</button>
      <button type="button" :class="{ active: tab === 'data' }" @click="tab = 'data'">Dati</button>
    </nav>

    <p v-if="error" class="alert">{{ error }}</p>

    <template v-if="data">
      <MonthView v-if="tab === 'month'" :data="data" />
      <SubscriptionsView v-else-if="tab === 'subs'" :data="data" @save="save" />
      <DeadlinesView v-else-if="tab === 'deadlines'" :data="data" />
      <ImportView v-else-if="tab === 'import'" :data="data" @save="save" />
      <DataView v-else :data="data" @save="save" @clear="clear" />
    </template>
  </main>
</template>
