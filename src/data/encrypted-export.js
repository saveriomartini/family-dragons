// Export / import cifrato con passphrase (Web Crypto API, nessuna dipendenza).
// AES-GCM 256 bit, chiave derivata con PBKDF2-SHA256. Il file esportato si può
// tenere su un cloud o passare all'altro dispositivo: senza passphrase è illeggibile.
// Se si perde la passphrase, il file NON è recuperabile.

import { validateData } from '../domain/model.js'
import { InvalidDataError } from './repository.js'

export const EXPORT_FORMAT = 'family-dragons/export'
const ITERATIONS = 310000
const subtle = () => globalThis.crypto.subtle

// A blocchi: passare milioni di byte come argomenti a String.fromCharCode
// supera il limite dello stack del browser (dati reali ~2 MB).
function toB64(bytes) {
  const u8 = new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < u8.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function deriveKey(passphrase, salt, iterations) {
  const material = await subtle().importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

export async function encryptExport(data, passphrase, { iterations = ITERATIONS } = {}) {
  if (!passphrase || passphrase.length < 8) throw new Error('La passphrase deve avere almeno 8 caratteri')
  const errors = validateData(data)
  if (errors.length) throw new InvalidDataError(errors)
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, iterations)
  const plaintext = new TextEncoder().encode(JSON.stringify(data))
  const ciphertext = await subtle().encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  return JSON.stringify({
    format: EXPORT_FORMAT,
    version: 1,
    kdf: { name: 'PBKDF2-SHA256', iterations, salt: toB64(salt) },
    cipher: { name: 'AES-GCM', iv: toB64(iv) },
    ciphertext: toB64(ciphertext)
  })
}

export async function decryptExport(text, passphrase) {
  let envelope
  try {
    envelope = JSON.parse(text)
  } catch {
    throw new Error('Il file non è un export valido')
  }
  if (envelope?.format !== EXPORT_FORMAT) throw new Error('Il file non è un export di Family Dragons')
  const key = await deriveKey(passphrase, fromB64(envelope.kdf.salt), envelope.kdf.iterations)
  let plaintext
  try {
    plaintext = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(envelope.cipher.iv) }, key, fromB64(envelope.ciphertext))
  } catch {
    throw new Error('Passphrase errata o file danneggiato')
  }
  const data = JSON.parse(new TextDecoder().decode(plaintext))
  const errors = validateData(data)
  if (errors.length) throw new InvalidDataError(errors)
  return data
}
