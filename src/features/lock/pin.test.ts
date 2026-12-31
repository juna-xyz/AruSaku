import { expect, it } from 'vitest'
import { getSettings } from '../../db/settings'
import { checkPin, setPin } from './pin'

it('counts wrong PINs tried in several tabs at once', async () => {
  await setPin('246810')
  const { lock } = await getSettings()
  if (!lock || lock === 'device') throw new Error('No PIN was set')
  const answers = await Promise.all(
    Array.from({ length: 7 }, () => checkPin('999999', lock).catch((error: Error) => error.message)),
  )
  expect(answers.filter((answer) => answer === 'PIN salah')).toHaveLength(5)
  expect(answers.filter((answer) => answer?.startsWith('Terlalu banyak percobaan'))).toHaveLength(2)
  await expect(checkPin('246810', lock)).rejects.toThrow('Terlalu banyak percobaan')
})
