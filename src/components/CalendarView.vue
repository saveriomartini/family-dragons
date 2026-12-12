<script setup>
// «Calendario»: gli addebiti automatici attesi e il saldo del conto corrente dopo ognuno.
import { computed } from 'vue'
import { calendar } from '../domain/view.js'
import { formatAmount } from '../domain/money.js'
import BalanceChart from './charts/BalanceChart.vue'

const props = defineProps({ bundle: { type: Object, required: true } })
const money = (c) => formatAmount(c)
const cal = computed(() => calendar(props.bundle))
const fmt = (d) => (d ? d.split('-').reverse().join('.') : '')
const negative = computed(() => cal.value.lowest && cal.value.lowest.saldo_previsto_dopo < 0)
</script>

<template>
  <section>
    <div v-if="cal.balance" class="hero" :class="{ negative }">
      <div class="hero-label">Saldo del conto corrente al {{ fmt(cal.balance.at) }}</div>
      <div class="hero-value">{{ money(cal.balance.amount) }}</div>
      <div v-if="cal.lowest" class="hero-sub">
        Punto più basso previsto: {{ money(cal.lowest.saldo_previsto_dopo) }} il {{ fmt(cal.lowest.data_prevista) }}, dopo {{ cal.lowest.nome }}
      </div>
    </div>
    <p v-if="negative" class="alert">
      Con questi addebiti il conto andrebbe in rosso: versate prima del {{ fmt(cal.lowest.data_prevista) }} o spostate una spesa.
    </p>
    <p class="muted small">
      Solo addebiti automatici e stipendi regolari: le spese con le carte non sono comprese.
      Le voci pagate con carta o PayPal non toccano il conto corrente e non spostano il saldo.
    </p>

    <BalanceChart :bundle="bundle" />

    <h2>In arrivo</h2>
    <table class="calendar">
      <thead><tr><th>Data</th><th>Voce</th><th class="num">Importo</th><th class="num">Saldo dopo</th></tr></thead>
      <tbody>
        <tr v-for="r in cal.upcoming" :key="r.voce_id + r.data_prevista" :class="{ income: r.tipo === 'entrata', other: !r.dal_conto_corrente }">
          <td class="num-left">{{ fmt(r.data_prevista) }}</td>
          <td>
            {{ r.nome }}
            <span v-if="r.priorita" class="badge">{{ r.priorita }}</span>
            <div v-if="!r.dal_conto_corrente" class="muted small">{{ r.canale }}</div>
          </td>
          <td class="num" :class="{ ok: r.tipo === 'entrata' }">{{ r.tipo === 'entrata' ? '+' : '−' }}{{ money(r.importo_previsto) }}</td>
          <td class="num" :class="{ neg: r.saldo_previsto_dopo < 0 }">{{ r.saldo_previsto_dopo == null ? '—' : money(r.saldo_previsto_dopo) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!cal.upcoming.length" class="muted">Nessun addebito automatico in arrivo.</p>

    <template v-if="cal.missing.length">
      <h2>Attesi ma non ancora visti</h2>
      <p class="muted small">Previsti prima del {{ fmt(cal.balance.at) }} ma non ancora negli estratti: controllare al prossimo import.</p>
      <ul class="plain">
        <li v-for="r in cal.missing" :key="r.voce_id + r.data_prevista" class="small">
          {{ fmt(r.data_prevista) }} · {{ r.nome }} · {{ money(r.importo_previsto) }} <span class="muted">· {{ r.canale }}</span>
        </li>
      </ul>
    </template>

    <template v-if="cal.done.length">
      <h2>Già passati questo mese</h2>
      <ul class="plain">
        <li v-for="r in cal.done" :key="r.voce_id + r.data_prevista" class="muted small">
          {{ fmt(r.pagato_il || r.data_prevista) }} · {{ r.nome }} · {{ money(r.importo_previsto) }}
        </li>
      </ul>
    </template>
  </section>
</template>
