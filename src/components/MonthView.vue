<script setup>
// «Questo mese»: quanto resta, la cascata delle priorità e dove vanno le spese variabili.
import { computed, ref, watch } from 'vue'
import { cascadeDetail, cascadeFor, comparedDrilldown, fixedFor, months, monthOfKey, pace, planFor, upcomingRenewals } from '../domain/view.js'
import { formatAmount } from '../domain/money.js'
import DrillNode from './DrillNode.vue'
import CumulativeChart from './charts/CumulativeChart.vue'
import WaterfallChart from './charts/WaterfallChart.vue'
import BandsChart from './charts/BandsChart.vue'

const props = defineProps({
  bundle: { type: Object, required: true },
  today: { type: String, required: true }
})

const money = (c) => formatAmount(c)
const all = computed(() => months(props.bundle))
const month = ref(monthOfKey(props.bundle.meta.mese_corrente))
watch(() => props.bundle, (b) => { month.value = monthOfKey(b.meta.mese_corrente) })
const idx = computed(() => all.value.indexOf(month.value))

const plan = computed(() => planFor(props.bundle, month.value))
const cascade = computed(() => cascadeFor(props.bundle, month.value))
const fixed = computed(() => fixedFor(props.bundle, month.value))
const compared = computed(() => comparedDrilldown(props.bundle, [month.value], (m) => m.natura === 'variabile'))
const tree = computed(() => compared.value.tree)
const alerts = computed(() => tree.value.flatMap((g) => g.children).filter((c) => c.alto || c.nuovo))
const maxGroup = computed(() => Math.max(1, ...tree.value.map((g) => g.total)))
const rhythm = computed(() => pace(props.bundle, month.value, props.today))
const soon = computed(() => upcomingRenewals(props.bundle, props.today, 2).filter((r) => r.deadline && r.deadline >= props.today))
const isCurrent = computed(() => month.value === monthOfKey(props.bundle.meta.mese_corrente))
const showFixed = ref(false)
const openLevel = ref(null)
const detail = computed(() => (openLevel.value ? cascadeDetail(props.bundle, month.value, openLevel.value) : null))
const FREQ = { trimestrale: 'quota 1/3', annuale: 'quota 1/12', irregolare: 'media 12 mesi' }

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('it-CH', { month: 'long', year: 'numeric' })
})
const usedShare = computed(() => {
  const p = plan.value
  return p && p.disponibile > 0 ? Math.min(1, Math.max(0, p.variabili / p.disponibile)) : 1
})
const fmt = (d) => d.split('-').reverse().join('.')
</script>

<template>
  <section v-if="plan">
    <nav class="month-nav">
      <button type="button" class="btn secondary" aria-label="Mese precedente" :disabled="idx <= 0" @click="month = all[idx - 1]">‹</button>
      <strong>{{ monthLabel }}</strong>
      <button type="button" class="btn secondary" aria-label="Mese successivo" :disabled="idx >= all.length - 1" @click="month = all[idx + 1]">›</button>
    </nav>

    <div class="hero" :class="{ negative: plan.resta < 0 }">
      <div class="hero-label">{{ isCurrent ? 'Resta per le spese variabili' : 'Rimasto per le spese variabili' }}</div>
      <div class="hero-value">{{ money(plan.resta) }}</div>
      <div v-if="rhythm && rhythm.daysLeft > 0" class="hero-sub">
        {{ rhythm.daysLeft }} giorni · circa {{ money(rhythm.perDay) }} al giorno
      </div>
      <div class="meter" aria-hidden="true"><span :style="{ width: `${usedShare * 100}%` }" /></div>
      <div class="hero-sub">Speso {{ money(plan.variabili) }} di {{ money(plan.disponibile) }} disponibili</div>
    </div>

    <h2>Il mese giorno per giorno</h2>
    <p class="muted small">Spese variabili accumulate nel mese, rispetto al disponibile distribuito sui giorni e a un mese medio.</p>
    <CumulativeChart :bundle="bundle" :month="month" />

    <p v-for="r in soon" :key="r.voce + r.date" class="alert">
      Entro il {{ fmt(r.deadline) }}: decidere se tenere {{ r.label }} (rinnovo il {{ fmt(r.date) }}).
    </p>

    <h2>La cascata del mese</h2>
    <p class="muted small">
      Le entrate ({{ money(plan.entrate_usate) }}) coprono le priorità in ordine.
      <template v-if="cascade.firstUncovered">Dal livello {{ cascade.firstUncovered.priorita }} in giù non bastano.</template>
      <template v-else>Questo mese bastano per tutti i livelli.</template>
    </p>
    <WaterfallChart :bundle="bundle" :month="month" @select="(p) => (openLevel = p && p.startsWith('P') ? p : openLevel)" />
    <p class="muted small">Tocca una barra o un livello per vedere le voci e le spese che lo compongono.</p>
    <ol class="cascade">
      <li
        v-for="l in [...cascade.levels, ...(cascade.outside ? [cascade.outside] : [])]" :key="l.priorita"
        :class="{ uncovered: l.coperto === false, open: openLevel === l.priorita, outside: l.priorita === 'FC' }"
      >
        <button type="button" class="level-toggle" :aria-expanded="openLevel === l.priorita" @click="openLevel = openLevel === l.priorita ? null : l.priorita">
          <span class="code">{{ l.priorita }}</span>
          <span class="name">
            {{ l.nome }}
            <span v-if="l.attese_variabili || l.speso_variabili" class="muted small">
              · speso {{ money(l.speso_variabili) }}<template v-if="l.attese_variabili"> su {{ money(l.attese_variabili) }} attesi</template>
            </span>
          </span>
          <span class="amount">{{ money(l.impegno) }}</span>
          <span class="state">{{ l.priorita === 'FC' ? 'a parte' : l.coperto ? '✓' : `manca ${money(l.scoperto)}` }}</span>
        </button>
        <div v-if="openLevel === l.priorita && detail" class="level-detail">
          <p class="muted small">
            Impegno = voci ricorrenti {{ money(l.quota_voci) }}
            <template v-if="l.attese_variabili || l.speso_variabili">
              + spese variabili {{ money(Math.max(l.attese_variabili, l.speso_variabili)) }}
              ({{ l.speso_variabili >= l.attese_variabili ? 'già spese' : `attese in media; finora ${money(l.speso_variabili)}` }})
            </template>
          </p>
          <table v-if="detail.voci.length" class="ledger">
            <thead><tr><th>Voce</th><th class="num">Quota</th><th class="num">Pagato nel mese</th></tr></thead>
            <tbody>
              <tr v-for="v in detail.voci" :key="v.id">
                <td>
                  {{ v.nome }}
                  <span v-if="FREQ[v.frequenza]" class="muted small"> · {{ FREQ[v.frequenza] }}</span>
                  <div class="muted small">{{ v.flessibilita }}<template v-if="v.canale"> · {{ v.canale }}</template></div>
                </td>
                <td class="num">{{ money(v.quota) }}</td>
                <td class="num" :class="{ muted: !v.pagato }">{{ v.pagato ? money(v.pagato) : 'non ancora' }}</td>
              </tr>
            </tbody>
          </table>
          <template v-if="detail.nVariabili">
            <p class="small"><strong>Spese variabili</strong> · {{ detail.nVariabili }} movimenti</p>
            <ul class="drill-list root">
              <DrillNode v-for="g in detail.variabili" :key="g.key" :node="g" />
            </ul>
          </template>
          <p v-if="!detail.voci.length && !detail.nVariabili" class="muted small">Niente in questo livello nel mese.</p>
          <p v-if="l.priorita === 'FC'" class="muted small">
            Le imposte non consumano le entrate della cascata: dopo tutti i livelli restano {{ money(l.accantonabile) }} da poter accantonare.
          </p>
        </div>
      </li>
    </ol>

    <h2>Il conto del mese</h2>
    <table class="ledger">
      <tbody>
        <tr>
          <td>Entrate {{ plan.entrate_reali >= plan.entrate_previste ? 'reali' : 'previste' }}</td>
          <td class="num">{{ money(plan.entrate_usate) }}</td>
        </tr>
        <tr v-if="plan.entrate_reali < plan.entrate_previste" class="muted small">
          <td>già arrivate</td><td class="num">{{ money(plan.entrate_reali) }}</td>
        </tr>
        <tr>
          <td><button type="button" class="link" @click="showFixed = !showFixed">Spese fisse obbligatorie</button></td>
          <td class="num">−{{ money(plan.fisse) }}</td>
        </tr>
        <tr v-for="c in showFixed ? fixed.mandatory : []" :key="c.id" class="sub">
          <td>{{ c.nome }}<span v-if="c.frequenza !== 'mensile'" class="muted"> · quota {{ c.frequenza === 'trimestrale' ? '1/3' : c.frequenza === 'annuale' ? '1/12' : 'media' }}</span></td>
          <td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr>
          <td><button type="button" class="link" @click="showFixed = !showFixed">Abbonamenti</button></td>
          <td class="num">−{{ money(plan.abbonamenti) }}</td>
        </tr>
        <tr v-for="c in showFixed ? fixed.subscriptions : []" :key="c.id" class="sub">
          <td>{{ c.nome }}</td><td class="num">{{ money(c.quota) }}</td>
        </tr>
        <tr class="total"><td>Disponibile per le variabili</td><td class="num">{{ money(plan.disponibile) }}</td></tr>
        <tr><td>Spese variabili</td><td class="num">−{{ money(plan.variabili) }}</td></tr>
        <tr class="total" :class="{ neg: plan.resta < 0 }"><td>Resta</td><td class="num">{{ money(plan.resta) }}</td></tr>
      </tbody>
    </table>

    <h2>Dove vanno le spese variabili</h2>
    <p class="muted small">
      Tocca una riga per scendere: gruppo → categoria → esercente → movimenti.
      Confronto con la media dei {{ compared.before }} mesi precedenti<template v-if="compared.fraction < 1">, riportata al {{ Math.round(compared.fraction * 100) }}% del mese già passato</template><template v-if="compared.hasLastYear"> e con lo stesso mese dell'anno scorso</template>.
    </p>
    <BandsChart :bundle="bundle" :month="month" />
    <p class="muted small">La banda grigia va dal mese più basso al più alto dei 6 precedenti, la tacca è la media, il punto è questo mese (rosso se ben sopra).</p>
    <p v-if="alerts.length" class="alert">
      Sopra la media:
      <template v-for="(c, i) in alerts" :key="c.key">{{ i ? ', ' : '' }}{{ c.label }} {{ money(c.total) }}{{ c.nuovo ? ' (nuova)' : ` (media ${money(c.media)})` }}</template>.
    </p>
    <ul class="drill-list root">
      <DrillNode v-for="g in tree" :key="g.key" :node="g" :share="g.total / maxGroup" />
    </ul>
    <p v-if="!tree.length" class="muted">Nessuna spesa variabile in questo mese.</p>
  </section>
</template>
