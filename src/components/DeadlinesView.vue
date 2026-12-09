<script setup>
// «Scadenze»: rinnovi dei prossimi 12 mesi e date entro cui disdire.
import { computed } from 'vue'
import { upcomingRenewals } from '../domain/commitments.js'

const props = defineProps({
  data: { type: Object, required: true }
})

const today = new Date().toISOString().slice(0, 10)
const items = computed(() => upcomingRenewals(props.data, today, 12))
const fmt = (d) => d.split('-').reverse().join('.')
const days = (d) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000)
const TYPE = { mandatory: 'obbligatoria', subscription: 'abbonamento' }
const DECISION = { keep: 'tengo', review: 'da valutare', cancel: 'da disdire' }
</script>

<template>
  <section>
    <h2>Prossimi 12 mesi</h2>
    <ul class="deadlines">
      <li v-for="r in items" :key="r.commitment.id + r.date" :class="{ urgent: r.deadline && days(r.deadline) <= 30 }">
        <div class="when">
          <template v-if="r.deadline">
            <strong>entro il {{ fmt(r.deadline) }}</strong>
            <span class="muted small">tra {{ days(r.deadline) }} giorni</span>
          </template>
          <template v-else>
            <strong>rinnovo {{ fmt(r.date) }}</strong>
            <span class="muted small">preavviso da inserire</span>
          </template>
        </div>
        <div class="what">
          <strong>{{ r.label }}</strong>
          <span class="muted small">
            {{ TYPE[r.commitment.type] }} · rinnovo il {{ fmt(r.date) }}<template v-if="r.noticeDays != null">, preavviso {{ r.noticeDays }} giorni</template>
            <template v-if="r.commitment.decision"> · {{ DECISION[r.commitment.decision] }}</template>
          </span>
        </div>
      </li>
    </ul>
    <p v-if="!items.length" class="muted">Nessuna scadenza nei prossimi 12 mesi.</p>
    <p class="muted small">
      Le date di rinnovo vengono dal file di configurazione; i preavvisi vanno presi dai contratti.
    </p>
  </section>
</template>
