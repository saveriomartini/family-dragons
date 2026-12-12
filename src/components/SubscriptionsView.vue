<script setup>
// «Abbonamenti»: quanto costano in un anno e quali rimettere in discussione.
// Le decisioni si salvano qui e si mandano alla pipeline con un file (scheda Dati).
import { computed, ref } from 'vue'
import { annualTotal, decisionOf, subscriptionTree } from '../domain/view.js'
import { DECISIONS } from '../data/decisions.js'
import { formatAmount } from '../domain/money.js'
import { subscriptionsTreemap } from '../domain/charts.js'
import TreemapChart from './charts/TreemapChart.vue'

const props = defineProps({
  bundle: { type: Object, required: true },
  pending: { type: Object, required: true }
})
const emit = defineEmits(['decide'])

const money = (c) => formatAmount(c)
const kind = ref('abbonamento')
const LABEL = { tengo: 'Tengo', 'da valutare': 'Da valutare', 'da disdire': 'Da disdire' }
const CSS = { tengo: 'keep', 'da valutare': 'review', 'da disdire': 'cancel' }
const STATUS = { 'in prova': 'in prova' }

const rows = computed(() => subscriptionTree(props.bundle, { type: kind.value }))
const map = computed(() => subscriptionsTreemap(props.bundle, kind.value))
const total = computed(() => annualTotal(rows.value))
const count = computed(() => rows.value.reduce((s, c) => s + 1 + c.children.length, 0))
const toCancel = computed(() => {
  let s = 0
  for (const c of rows.value) {
    if (decisionOf(c, props.pending) === 'da disdire') s += c.costo_annuo
    for (const k of c.children) if (decisionOf(k, props.pending) === 'da disdire') s += k.costo_annuo
  }
  return s
})
const dec = (v) => decisionOf(v, props.pending)
const toggle = (v, d) => emit('decide', v.id, dec(v) === d ? null : d)
const fmtMonth = (k) => (k ? `${k.slice(5, 7)}.${k.slice(0, 4)}` : '—')
</script>

<template>
  <section>
    <div class="segmented" role="group" aria-label="Tipo di voce">
      <button type="button" :class="{ active: kind === 'abbonamento' }" @click="kind = 'abbonamento'">Abbonamenti</button>
      <button type="button" :class="{ active: kind === 'obbligatoria' }" @click="kind = 'obbligatoria'">Spese fisse</button>
    </div>

    <div class="hero">
      <div class="hero-label">{{ kind === 'abbonamento' ? 'Abbonamenti' : 'Spese fisse' }} in un anno</div>
      <div class="hero-value">{{ money(total) }}</div>
      <div class="hero-sub">{{ count }} voci · {{ money(Math.round(total / 12)) }} al mese</div>
      <div v-if="toCancel" class="hero-sub ok">Disdicendo quelli segnati risparmiate {{ money(toCancel) }} all'anno</div>
    </div>

    <TreemapChart :nodes="map" label="Costo annuo delle voci: la superficie è il costo" :height="300" />
    <p class="muted small">La superficie è il costo annuo; tocca un riquadro per entrare (es. Swisscom).</p>

    <ul class="subs">
      <li v-for="c in rows" :key="c.id" class="sub-card">
        <div class="sub-head">
          <div>
            <strong>{{ c.nome }}</strong>
            <span class="badge">{{ c.priorita }}</span>
            <span v-if="STATUS[c.stato]" class="badge">{{ STATUS[c.stato] }}</span>
            <div class="muted small">
              {{ c.canale || 'canale da indicare' }} · ultimo pagamento {{ fmtMonth(c.ultimo_mese_pagato) }}
              · pagati {{ money(c.pagato_12_mesi) }} in 12 mesi
            </div>
          </div>
          <div class="sub-cost">
            <div>{{ money(c.costo_annuo) }}<span class="muted small"> / anno</span></div>
            <div class="muted small">{{ money(c.quota_corrente) }} / mese</div>
          </div>
        </div>
        <p v-if="c.nota" class="muted small">{{ c.nota }}</p>
        <div class="decision" role="group" :aria-label="`Decisione per ${c.nome}`">
          <button
            v-for="d in DECISIONS" :key="d" type="button"
            :class="['chip', CSS[d], { active: dec(c) === d }]"
            @click="toggle(c, d)"
          >
            {{ LABEL[d] }}
          </button>
          <span v-if="pending[c.id]" class="muted small">da inviare</span>
        </div>
        <ul v-if="c.children.length" class="children">
          <li v-for="k in c.children" :key="k.id">
            <span>
              {{ k.nome }}
              <span v-if="k.tipo === 'obbligatoria'" class="badge">fisso</span>
              <span v-if="k.mese_fine" class="muted small"> · fino a {{ k.mese_fine.split('-').reverse().join('.') }}</span>
            </span>
            <span class="muted small">{{ money(k.quota_corrente) }} / mese</span>
            <span v-if="k.tipo === 'abbonamento'" class="decision compact">
              <button
                v-for="d in DECISIONS" :key="d" type="button"
                :class="['chip', CSS[d], { active: dec(k) === d }]"
                @click="toggle(k, d)"
              >{{ LABEL[d] }}</button>
            </span>
          </li>
          <li class="muted small">Compresi nell'addebito di {{ c.nome }}.</li>
        </ul>
      </li>
    </ul>
    <p v-if="!rows.length" class="muted">Nessuna voce.</p>
  </section>
</template>
