/** Password encryption for backups: PBKDF2-SHA256 key derivation + AES-256-GCM (WebCrypto only). */
export const ITERATIONS = 600_000

export interface Envelope {
  app: 'AruSaku'
  kind: 'encrypted-backup'
  formatVersion: 1
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string }
  cipher: { name: 'AES-GCM'; iv: string }
  ciphertext: string
}

function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

// The header is authenticated too, so tampering with the parameters is detected.
const header = (e: Pick<Envelope, 'kdf' | 'cipher'>) =>
  new TextEncoder().encode(JSON.stringify([e.kdf, e.cipher]))

export async function encryptText(plain: string, password: string): Promise<Envelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const meta = {
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
  } as const
  const key = await deriveKey(password, salt, ITERATIONS)
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header(meta) },
    key,
    new TextEncoder().encode(plain),
  )
  return {
    app: 'AruSaku',
    kind: 'encrypted-backup',
    formatVersion: 1,
    ...meta,
    ciphertext: toBase64(new Uint8Array(encrypted)),
  }
}

export async function decryptEnvelope(envelope: Envelope, password: string): Promise<string> {
  const iterations = envelope.kdf?.iterations
  // Bounded so a crafted file cannot freeze the device.
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 2_000_000)
    throw new Error('Parameter enkripsi tidak didukung')
  try {
    const key = await deriveKey(password, fromBase64(envelope.kdf.salt), iterations)
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv), additionalData: header(envelope) },
      key,
      fromBase64(envelope.ciphertext),
    )
    return new TextDecoder().decode(plain)
  } catch {
    throw new Error('Password salah atau file backup rusak')
  }
}
