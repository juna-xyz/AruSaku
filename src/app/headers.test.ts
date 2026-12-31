import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Vercel matches header rules on the path alone, so a 404 gets them too. A file that is missing for a moment
// during a deployment, kept for a year, would stop every later update from installing. The service worker
// already stores all assets, so a long cache gains nothing.
it('lets no response be kept without asking the server again', () => {
  const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
    headers: { headers: { key: string; value: string }[] }[]
  }
  const rules = headers.flatMap((rule) => rule.headers).filter(({ key }) => key === 'Cache-Control')
  for (const { value } of rules) expect(value).toBe('public, max-age=0, must-revalidate')
})
