<script setup>
import { computed, ref } from 'vue'
import { parseUbsFile } from '../import/ubs.js'
import { importFiles } from '../domain/importer.js'
import { loadRules, reapplyRules } from '../domain/rules.js'

const props = defineProps({
  data: { type: Object, required: true }
})
const emit = defineEmits(['save'])

const preview = ref(null)
const fileErrors = ref([])
const message = ref('')
const busy = ref(false)

const ruleCount = computed(() => {
  const r = props.data.categoryRules
  if (!r) return 0
  return ['merchantRules', 'signedRules', 'keywordRules', 'kindRules', 'sectorRules'].reduce((s, k) => s + (r[k]?.length ?? 0), 0)
})

async function readBytes(file) {
  return new Uint8Array(await file.arrayBuffer())
}

async function onRules(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  message.value = ''
  try {
    const json = JSON.parse(await file.text())
    const loaded = loadRules(props.data, json)
    const { data, changed } = reapplyRules(loaded.data)
    emit('save', data)
    message.value = `Configurazione caricata: ${loaded.addedCategories} categorie nuove, ${loaded.commitments} voci ricorrenti, ${changed} movimenti ricategorizzati.`
  } catch (e) {
    message.value = `Regole non caricate: ${e.message}`
  }
}

async function onFiles(event) {
  const files = [...event.target.files]
  event.target.value = ''
  if (!files.length) return
  busy.value = true
  message.value = ''
  fileErrors.value = []
  const parsed = []
  for (const f of files) {
    try {
      parsed.push(parseUbsFile(await readBytes(f), f.name))
    } catch (e) {
      fileErrors.value.push(`${f.name}: ${e.message}`)
    }
  }
  try {
    preview.value = parsed.length ? importFiles(props.data, parsed) : null
  } catch (e) {
    preview.value = null
    fileErrors.value.push(e.message)
  }
  busy.value = false
}

function confirmImport() {
  emit('save', preview.value.data)
  const r = preview.value.report
  message.value = `Importati ${r.added} movimenti. ${r.uncategorized} senza categoria.`
  preview.value = null
}

function checks(f) {
  const out = []
  if (f.format === 'ubs-account') {
    out.push(f.balanceErrors ? `${f.balanceErrors} saldi incoerenti: manca qualche movimento` : 'saldi coerenti')
    if (f.truncated) out.push('troncato a 1000 movimenti: esporta periodi più brevi')
  } else if (f.totalsMatch != null) {
    out.push(f.totalsMatch ? 'totali UBS verificati' : 'totali diversi da quelli UBS')
  }
  out.push(f.encoding)
  return out.join(' · ')
}
const warn = (f) => f.balanceErrors > 0 || f.truncated || f.totalsMatch === false
</script>

<template>
  <section>
    <h2>1. Configurazione personale</h2>
    <p class="muted">
      {{ ruleCount ? `${ruleCount} regole e ${(data.commitments ?? []).length} voci ricorrenti caricate.` : 'Nessuna configurazione: i movimenti resteranno senza categoria e non ci saranno spese fisse.' }}
      Il file (categorie, regole, spese fisse, abbonamenti) resta nel browser e nel backup cifrato, mai nel repository.
    </p>
    <label class="btn secondary">
      Carica configurazione (.json)
      <input name="rules-file" type="file" accept=".json,application/json" hidden @change="onRules">
    </label>

    <h2>2. Export UBS</h2>
    <p class="muted">
      Seleziona insieme tutti i CSV della settimana: conto comune, conto mutuo, carte.
      I movimenti già importati vengono riconosciuti e saltati.
    </p>
    <label class="btn">
      Scegli i file CSV
      <input name="ubs-files" type="file" accept=".csv,text/csv" multiple hidden @change="onFiles">
    </label>
    <span v-if="busy" class="muted"> Lettura in corso…</span>

    <p v-for="e in fileErrors" :key="e" class="alert">{{ e }}</p>

    <template v-if="preview">
      <h2>Anteprima</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>File</th><th>Conto</th><th class="num">Righe</th><th class="num">Nuove</th><th class="num">Già presenti</th><th>Controlli</th></tr>
          </thead>
          <tbody>
            <tr v-for="f in preview.report.files" :key="f.fileName">
              <td>{{ f.fileName }}</td>
              <td>{{ f.label }}</td>
              <td class="num">{{ f.rows }}</td>
              <td class="num">{{ f.added }}</td>
              <td class="num">{{ f.duplicates }}</td>
              <td :class="warn(f) ? 'neg' : 'muted'">{{ checks(f) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="cards">
        <div class="card"><div class="label">Righe nuove</div><div class="value">{{ preview.report.added }}</div></div>
        <div class="card"><div class="label">Giroconti abbinati</div><div class="value">{{ preview.report.transfersPaired + preview.report.transfersClosed }}</div></div>
        <div class="card"><div class="label">Giroconti in attesa dell'altro lato</div><div class="value">{{ preview.report.transfersOpen }}</div></div>
        <div class="card"><div class="label">Senza categoria</div><div class="value">{{ preview.report.uncategorized }}</div></div>
      </div>
      <p v-if="preview.report.createdAccounts.length" class="muted">
        Conti nuovi: {{ preview.report.createdAccounts.join(', ') }}
      </p>
      <p v-if="preview.report.updated" class="muted">
        {{ preview.report.updated }} movimenti di carta in sospeso ora risultano contabilizzati.
      </p>

      <div class="row-actions">
        <button type="button" class="btn" :disabled="!preview.report.added && !preview.report.updated" @click="confirmImport">Importa</button>
        <button type="button" class="btn secondary" @click="preview = null">Annulla</button>
      </div>
    </template>

    <p v-if="message" class="alert">{{ message }}</p>
  </section>
</template>
