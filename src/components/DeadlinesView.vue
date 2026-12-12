<script setup>
// «Scadenze»: i rinnovi dei prossimi 12 mesi e la data entro cui disdire.
import { computed } from 'vue'
import { upcomingRenewals } from '../domain/view.js'

const props = defineProps({
  bundle: { type: Object, required: true },
  today: { type: String, required: true }
})
const list = computed(() => upcomingRenewals(props.bundle, props.today, 12))
const fmt = (d) => d.split('-').reverse().join('.')
const soon = (r) => r.deadline && (Date.parse(r.deadline) - Date.parse(props.today)) / 86400000 <= 30
</script>

<template>
  <section>
    <p class="muted small">Rinnovi dei prossimi 12 mesi. Dove manca il preavviso, va aggiunto in seed_rinnovi.csv.</p>
    <ul class="deadlines">
      <li v-for="r in list" :key="r.voce + r.date" :class="{ urgent: soon(r) }">
        <div class="when">
          <strong>{{ r.deadline ? `Disdire entro il ${fmt(r.deadline)}` : 'Preavviso da indicare' }}</strong>
          <span class="muted small">rinnovo il {{ fmt(r.date) }}</span>
        </div>
        <div class="what">
          <span>{{ r.label }}</span>
          <span v-if="r.noticeDays != null" class="muted small">{{ r.noticeDays }} giorni di preavviso</span>
        </div>
      </li>
    </ul>
    <p v-if="!list.length" class="muted">Nessun rinnovo nei prossimi 12 mesi.</p>
  </section>
</template>
