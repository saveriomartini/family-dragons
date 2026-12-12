// Il file dei dati esportato dalla pipeline (`fd export`): JSON compresso e cifrato.
// AES-GCM 256 con chiave PBKDF2-SHA256, come il vecchio backup dell'app. Il file si
// può tenere su un cloud o passare al telefono: senza passphrase è illeggibile.

import { validateBundle } from '../domain/view.js'

export const BUNDLE_FORMAT = 'family-dragons/marts'
const subtle = () => globalThis.crypto.subtle
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export class BundleError extends Error {}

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

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function gzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function decryptBundle(text, passphrase) {
  let env
  try {
    env = JSON.parse(text)
  } catch {
    throw new BundleError('Il file non è un file dati di Family Dragons')
  }
  if (env?.format !== BUNDLE_FORMAT) throw new BundleError('Il file non è un file dati di Family Dragons (.fdm)')
  const key = await deriveKey(passphrase, fromB64(env.kdf.salt), env.kdf.iterations)
  let plain
  try {
    plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(env.cipher.iv) }, key, fromB64(env.ciphertext))
  } catch {
    throw new BundleError('Passphrase errata o file danneggiato')
  }
  const bytes = env.compression === 'gzip' ? await gunzip(new Uint8Array(plain)) : new Uint8Array(plain)
  const bundle = JSON.parse(new TextDecoder().decode(bytes))
  const errors = validateBundle(bundle)
  if (errors.length) throw new BundleError(errors.join('\n'))
  return bundle
}

/** Solo per i test e i dati di esempio: stesso formato della pipeline. */
export async function encryptBundle(bundle, passphrase, { iterations = 310000 } = {}) {
  const b64 = (u8) => {
    let s = ''
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
    return btoa(s)
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, iterations)
  const plain = await gzip(new TextEncoder().encode(JSON.stringify(bundle)))
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, plain))
  return JSON.stringify({
    format: BUNDLE_FORMAT, version: 1, compression: 'gzip',
    kdf: { name: 'PBKDF2-SHA256', iterations, salt: b64(salt) },
    cipher: { name: 'AES-GCM', iv: b64(iv) },
    ciphertext: b64(ct)
  })
}
