<script setup>
import { ref } from 'vue'
import { decryptExport, encryptExport } from '../data/encrypted-export.js'
import { demoData } from '../data/demo.js'
import { currentMonth } from '../domain/dates.js'

const props = defineProps({
  data: { type: Object, required: true }
})
const emit = defineEmits(['save', 'clear'])

const passphrase = ref('')
const message = ref('')
const pendingBackup = ref(null)

const span = (d) => {
  const dates = d.transactions.map((t) => t.date).sort()
  return dates.length ? `dal ${dates[0]} al ${dates.at(-1)}` : 'nessun movimento'
}

async function exportBackup() {
  message.value = ''
  try {
    const text = await encryptExport(props.data, passphrase.value)
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `family-dragons-${new Date().toISOString().slice(0, 10)}.export.json`
    a.click()
    URL.revokeObjectURL(url)
    message.value = 'Backup cifrato scaricato. Senza la passphrase non si può riaprire.'
  } catch (e) {
    message.value = e.message
  }
}

async function importBackup(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    pendingBackup.value = await decryptExport(await file.text(), passphrase.value)
  } catch (e) {
    message.value = e.message
  }
}

function confirmRestore() {
  emit('save', pendingBackup.value)
  message.value = `Backup ripristinato: ${pendingBackup.value.transactions.length} movimenti.`
  pendingBackup.value = null
}

function loadDemo() {
  emit('save', demoData(currentMonth()))
}

function clearAll() {
  emit('clear')
  message.value = 'Dati di questo browser cancellati.'
}
</script>

<template>
  <section>
    <h2>Backup cifrato</h2>
    <p class="muted">
      I dati vivono solo in questo browser. Il backup serve per conservarli e per passarli all'altro
      dispositivo: è cifrato con la passphrase (almeno 8 caratteri).
    </p>
    <div class="row-actions">
      <input id="backup-passphrase" v-model="passphrase" name="backup-passphrase" type="password" placeholder="Passphrase" autocomplete="new-password" aria-label="Passphrase del backup">
      <button type="button" class="btn" :disabled="passphrase.length < 8" @click="exportBackup">Scarica backup</button>
      <label class="btn secondary" :class="{ disabled: passphrase.length < 8 }">
        Carica backup
        <input name="backup-file" type="file" accept=".json" hidden :disabled="passphrase.length < 8" @change="importBackup">
      </label>
    </div>

    <div v-if="pendingBackup" class="alert">
      <p>
        Il backup contiene {{ pendingBackup.transactions.length }} movimenti ({{ span(pendingBackup) }}).
        Ora in questo browser ce ne sono {{ data.transactions.length }} ({{ span(data) }}).
        Ripristinando, i dati di questo browser vengono sostituiti.
      </p>
      <div class="row-actions">
        <button type="button" class="btn" @click="confirmRestore">Sostituisci con il backup</button>
        <button type="button" class="btn secondary" @click="pendingBackup = null">Annulla</button>
      </div>
    </div>

    <h2>Altro</h2>
    <p class="muted">{{ data.transactions.length }} movimenti, {{ data.accounts.length }} conti, {{ data.categories.length }} categorie.</p>
    <div class="row-actions">
      <button type="button" class="btn secondary" @click="loadDemo">Carica dati di esempio</button>
      <button type="button" class="link" @click="clearAll">Cancella i dati di questo browser</button>
    </div>

    <p v-if="message" class="alert">{{ message }}</p>
  </section>
</template>
