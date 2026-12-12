<script setup>
// «Dati»: carica il file della pipeline, manda le decisioni alla pipeline, dati di esempio.
import { computed, ref } from 'vue'
import { decryptBundle } from '../data/bundle.js'
import { decisionsFile } from '../data/decisions.js'

const props = defineProps({
  bundle: { type: Object, default: null },
  pending: { type: Object, required: true }
})
const emit = defineEmits(['loaded', 'demo', 'clear'])

const file = ref(null)
const passphrase = ref('')
const busy = ref(false)
const error = ref('')
const confirmClear = ref(false)
const nPending = computed(() => Object.keys(props.pending).length)
const fmtTime = (s) => (s ? new Date(s).toLocaleString('it-CH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const fmt = (d) => (d ? d.split('-').reverse().join('.') : '—')

function pick(e) {
  file.value = e.target.files?.[0] ?? null
  error.value = ''
}

async function load() {
  busy.value = true
  error.value = ''
  try {
    const bundle = await decryptBundle(await file.value.text(), passphrase.value)
    passphrase.value = ''
    emit('loaded', bundle)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

function download() {
  const blob = new Blob([decisionsFile(props.pending)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `decisioni-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}
</script>

<template>
  <section>
    <h2>I dati</h2>
    <p v-if="bundle && bundle.meta.esempio" class="alert">Stai guardando dati di esempio, tutti inventati.</p>
    <table v-if="bundle" class="ledger">
      <tbody>
        <tr><td>Movimenti fino al</td><td class="num">{{ fmt(bundle.meta.dati_al) }}</td></tr>
        <tr><td>File creato il</td><td class="num">{{ fmtTime(bundle.meta.generato_il) }}</td></tr>
        <tr><td>Movimenti</td><td class="num">{{ bundle.movimenti.length }}</td></tr>
      </tbody>
    </table>
    <p v-else class="muted">Nessun dato caricato.</p>

    <h2>Carica il file della pipeline</h2>
    <p class="muted small">
      Sul PC: <code>uv run fd export</code> crea <code>family-dragons-dati.fdm</code> nella cartella export.
      Il file è cifrato: serve la passphrase scelta all'export. I dati restano solo su questo dispositivo.
    </p>
    <div class="row-actions">
      <input type="file" name="fdm-file" accept=".fdm,application/json" @change="pick">
      <input v-model="passphrase" type="password" name="passphrase" placeholder="Passphrase" autocomplete="current-password">
      <button type="button" class="btn" :disabled="!file || !passphrase || busy" @click="load">{{ busy ? 'Apro…' : 'Carica' }}</button>
    </div>
    <p v-if="error" class="alert">{{ error }}</p>

    <h2>Decisioni da mandare alla pipeline</h2>
    <p class="muted small">
      Le decisioni prese su «Abbonamenti» restano qui finché non arrivano alla pipeline:
      scarica il file e buttalo nella cartella <code>_inbox</code> del lake, poi <code>fd run</code>.
      Al prossimo caricamento spariscono da qui.
    </p>
    <ul v-if="nPending" class="plain small">
      <li v-for="(d, voce) in pending" :key="voce">{{ voce }}: {{ d.decisione ?? 'nessuna decisione' }}</li>
    </ul>
    <div class="row-actions">
      <button type="button" class="btn secondary" :disabled="!nPending" @click="download">Scarica decisioni ({{ nPending }})</button>
    </div>

    <h2>Altro</h2>
    <div class="row-actions">
      <button type="button" class="btn secondary" @click="emit('demo')">Prova con dati di esempio</button>
      <button v-if="!confirmClear" type="button" class="link" @click="confirmClear = true">Cancella i dati da questo dispositivo</button>
      <template v-else>
        <span class="small">Cancellare dati e decisioni non inviate?</span>
        <button type="button" class="btn secondary" @click="emit('clear'); confirmClear = false">Sì, cancella</button>
        <button type="button" class="link" @click="confirmClear = false">Annulla</button>
      </template>
    </div>
  </section>
</template>
