/**
 * The web lock's PIN. Only an encrypted marker is stored: the right PIN is the one that decrypts it.
 */
import { decryptEnvelope, encryptText, type Envelope } from '../../backup/crypto'
import { db } from '../../db/db'
import { getSettings, setSettings } from '../../db/settings'

const FREE_ATTEMPTS = 5
/** Half a minute after the fifth wrong PIN, doubling up to an hour. */
export const retryWait = (fails: number) =>
  fails < FREE_ATTEMPTS ? 0 : Math.min(3_600_000, 30_000 * 2 ** (fails - FREE_ATTEMPTS))

export const isPin = (text: string) => /^\d{6,12}$/.test(text)

export async function setPin(pin: string) {
  const lock = await encryptText('AruSaku', pin)
  await setSettings({ lock, lockFails: 0 })
}

export async function checkPin(pin: string, lock: Envelope, now = Date.now()) {
  // One transaction, so attempts from several tabs at the same moment all count.
  const wait = await db.transaction('rw', db.settings, async () => {
    const { lockFails, lockFailedAt } = await getSettings()
    // A moment in the future was noted while the clock was ahead. The wait starts over now, or it would
    // turn away the right PIN until that day.
    const since = Math.min(lockFailedAt, now)
    const left = since + retryWait(lockFails) - now
    // Counted before checking, so closing the app halfway does not give a free attempt.
    await setSettings(left > 0 ? { lockFailedAt: since } : { lockFails: lockFails + 1, lockFailedAt: now })
    return left
  })
  if (wait > 0) throw new Error(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 1000)} detik.`)
  try {
    await decryptEnvelope(lock, pin)
  } catch {
    throw new Error('PIN salah')
  }
  await setSettings({ lockFails: 0 })
}
