import type { Transaction } from '../domain/types'
import { db } from './db'

export type Sort = 'newest' | 'oldest' | 'largest' | 'smallest'

/**
 * The first `limit` matches. Reads whole months, twice as many each round: a cursor would wake
 * JavaScript up for every record, which takes seconds on a phone when the match is far back.
 */
export function findTransactions(
  months: string[],
  { from, to, sort, limit }: { from: string; to: string; sort: Sort; limit: number },
  matches: (t: Transaction) => boolean,
  /** Asked between rounds, so a search the user has typed past does not hold up the next one. */
  wanted = () => true,
): Promise<Transaction[]> {
  const byDate = sort === 'newest' || sort === 'oldest'
  const direction = sort === 'largest' ? -1 : 1
  const keys = months
    .filter((month) => (!from || `${month}-31` >= from) && (!to || `${month}-01` <= to))
    .sort()
  if (sort !== 'oldest') keys.reverse()

  const read = async (month: string) => {
    const start = from > `${month}-01` ? from : `${month}-01`
    const end = to && to < `${month}-31` ? to : `${month}-31`
    const rows = await db.transactions
      .where('[date+time]')
      .between([start, ''], [end, '\uffff'], true, true)
      .toArray()
    return (sort === 'newest' ? rows.reverse() : rows).filter(matches)
  }

  return db.transaction('r', db.transactions, async () => {
    let found: Transaction[] = []
    for (let done = 0, size = 1; done < keys.length && wanted(); done += size, size *= 2) {
      const batch = await Promise.all(keys.slice(done, done + size).map(read))
      found = found.concat(...batch)
      if (byDate && found.length >= limit) break
      // Only the best rows so far are kept, so memory does not grow with the ledger.
      if (!byDate) found = found.sort((a, b) => direction * (a.amount - b.amount)).slice(0, limit)
    }
    return found.slice(0, limit)
  })
}
