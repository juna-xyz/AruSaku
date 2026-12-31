import { beforeEach, expect, it } from 'vitest'
import type { Envelope } from '../../backup/crypto'
import { getSettings } from '../../db/settings'
import { checkPin, setPin } from './pin'

const PIN = '246810'
let lock: Envelope
beforeEach(async () => {
  await setPin(PIN)
  lock = (await getSettings()).lock as Envelope
})
const answer = (pin: string, now?: number) => checkPin(pin, lock, now).catch((error: Error) => error.message)

it('counts wrong PINs tried in several tabs at once', async () => {
  const answers = await Promise.all(Array.from({ length: 7 }, () => answer('999999')))
  expect(answers.filter((text) => text === 'PIN salah')).toHaveLength(5)
  expect(answers.filter((text) => text?.startsWith('Terlalu banyak percobaan'))).toHaveLength(2)
  expect(await answer(PIN)).toContain('Terlalu banyak percobaan')
})

it('lets the right PIN in half a minute after a clock that was ahead is corrected', async () => {
  const now = Date.now()
  const ahead = now + 180 * 86_400_000
  for (let i = 0; i < 5; i++) expect(await answer('999999', ahead)).toBe('PIN salah')
  expect(await answer(PIN, now)).toContain('30 detik')
  expect(await answer(PIN, now + 29_000)).toContain('1 detik')
  expect(await answer(PIN, now + 30_000)).toBeUndefined()
})
