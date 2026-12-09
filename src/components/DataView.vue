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
    const data = await decryptExport(await file.text(), passphrase.value)
    emit('save', data)
    message.value = `Backup caricato: ${data.transactions.length} movimenti.`
  } catch (e) {
    message.value = e.message
  }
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
      <input v-model="passphrase" type="password" placeholder="Passphrase" autocomplete="new-password">
      <button type="button" class="btn" :disabled="passphrase.length < 8" @click="exportBackup">Scarica backup</button>
      <label class="btn secondary" :class="{ disabled: passphrase.length < 8 }">
        Carica backup
        <input type="file" accept=".json" hidden :disabled="passphrase.length < 8" @change="importBackup">
      </label>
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
