<script setup>
// «Abbonamenti»: quanto costano in un anno, e quali rimettere in discussione.
import { computed } from 'vue'
import { annualCost, lastPayment, linkIndex } from '../domain/commitments.js'
import { currentMonth } from '../domain/dates.js'
import { formatAmount } from '../domain/money.js'

const props = defineProps({
  data: { type: Object, required: true }
})
const emit = defineEmits(['save'])

const month = currentMonth()
const money = (c) => formatAmount(c, props.data.baseCurrency)
const DECISIONS = [
  { value: null, label: '—' },
  { value: 'keep', label: 'Tengo' },
  { value: 'review', label: 'Da valutare' },
  { value: 'cancel', label: 'Da disdire' }
]
const STATUS = { trial: 'in prova', ended: 'finito' }

const rows = computed(() => {
  const index = linkIndex(props.data)
  const commitments = props.data.commitments ?? []
  const all = commitments.filter((c) => c.type === 'subscription')
  const inside = (id) => commitments.filter((c) => c.containerId === id)
  const enrich = (c) => {
    const last = lastPayment(props.data, c, index)
    return { ...c, annual: annualCost(props.data, c, month, index), last: last?.date ?? null, lastAmount: last?.amount ?? null }
  }
  const top = all.filter((c) => !c.containerId).map(enrich)
  // Dentro un contenitore si mostrano tutte le voci, anche le rate obbligatorie.
  const children = (id) => inside(id).filter((c) => c.status !== 'ended').map(enrich).sort((a, b) => b.annual - a.annual)
  return top
    .filter((c) => c.status !== 'ended')
    .sort((a, b) => b.annual - a.annual)
    .map((c) => ({ ...c, children: children(c.id) }))
})

const total = computed(() => rows.value.reduce((s, c) => s + c.annual, 0))
const count = computed(() => rows.value.reduce((s, c) => s + (c.children.length || 1), 0))
const toCancel = computed(() => {
  let s = 0
  for (const c of rows.value) {
    if (c.decision === 'cancel') s += c.annual
    for (const k of c.children) if (k.decision === 'cancel') s += k.annual
  }
  return s
})

function decide(id, value) {
  const data = JSON.parse(JSON.stringify(props.data))
  data.commitments.find((c) => c.id === id).decision = value || null
  emit('save', data)
}
const fmtDate = (d) => (d ? d.split('-').reverse().join('.') : '—')
</script>

<template>
  <section>
    <div class="hero">
      <div class="hero-label">Abbonamenti in un anno</div>
      <div class="hero-value">{{ money(total) }}</div>
      <div class="hero-sub">{{ count }} voci · {{ money(Math.round(total / 12)) }} al mese</div>
      <div v-if="toCancel" class="hero-sub ok">Disdicendo quelli segnati risparmiate {{ money(toCancel) }} all'anno</div>
    </div>

    <ul class="subs">
      <li v-for="c in rows" :key="c.id" class="sub-card">
        <div class="sub-head">
          <div>
            <strong>{{ c.name }}</strong>
            <span v-if="STATUS[c.status]" class="badge">{{ STATUS[c.status] }}</span>
            <div class="muted small">
              {{ c.paidVia || 'canale da indicare' }} · ultimo pagamento {{ fmtDate(c.last) }}<template v-if="c.lastAmount != null">: {{ money(c.lastAmount) }}</template>
            </div>
          </div>
          <div class="sub-cost">
            <div>{{ money(c.annual) }}<span class="muted small"> / anno</span></div>
            <div class="muted small">{{ money(Math.round(c.annual / 12)) }} / mese</div>
          </div>
        </div>
        <p v-if="c.note" class="muted small">{{ c.note }}</p>
        <div class="decision" role="group" :aria-label="`Decisione per ${c.name}`">
          <button
            v-for="d in DECISIONS.slice(1)" :key="d.value" type="button"
            :class="['chip', d.value, { active: c.decision === d.value }]"
            @click="decide(c.id, c.decision === d.value ? null : d.value)"
          >
            {{ d.label }}
          </button>
        </div>
        <ul v-if="c.children.length" class="children">
          <li v-for="k in c.children" :key="k.id">
            <span>
              {{ k.name }}
              <span v-if="k.type === 'mandatory'" class="badge">rate</span>
              <span v-if="STATUS[k.status]" class="badge">{{ STATUS[k.status] }}</span>
              <span v-if="k.endMonth" class="muted small"> · fino a {{ k.endMonth.split('-').reverse().join('.') }}</span>
            </span>
            <span class="muted small">{{ k.annual ? `${money(Math.round(k.annual / 12))} / mese` : 'importo dalla fattura' }}</span>
            <span v-if="k.type === 'subscription'" class="decision compact">
              <button
                v-for="d in DECISIONS.slice(1)" :key="d.value" type="button"
                :class="['chip', d.value, { active: k.decision === d.value }]"
                @click="decide(k.id, k.decision === d.value ? null : d.value)"
              >{{ d.label }}</button>
            </span>
          </li>
          <li class="muted small">Compresi nell'addebito di {{ c.name }}: da dettagliare con la fattura.</li>
        </ul>
      </li>
    </ul>
    <p v-if="!rows.length" class="muted">Nessun abbonamento definito: carica il file di configurazione nella scheda Importa.</p>
  </section>
</template>
