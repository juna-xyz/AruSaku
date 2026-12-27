import { sum } from '../lib/money'
import type { Transaction } from './types'

/** Everything earned or spent in one category on one day, standing in for its transactions. */
export type Flow = Pick<Transaction, 'type' | 'date' | 'categoryId' | 'amount'> & { count: number }
/** Everything that moved through one wallet (or between two), enough to compute balances. */
export type Move = Pick<Transaction, 'type' | 'walletId' | 'toWalletId' | 'amount'>

export interface Condensed {
  flows: Flow[]
  moves: Move[]
}

/** Adds active transactions together without changing any total the app shows. */
export function condense(txs: Iterable<Transaction>): Condensed {
  const flows = new Map<string, Flow>()
  const moves = new Map<string, Move>()
  for (const { type, date, categoryId, walletId, toWalletId, amount, deletedAt } of txs) {
    if (deletedAt) continue
    const moveKey = JSON.stringify([type, walletId, toWalletId])
    const move = moves.get(moveKey)
    if (move) move.amount = sum([move.amount, amount])
    else moves.set(moveKey, { type, walletId, toWalletId, amount })
    if (type === 'transfer') continue
    const flowKey = `${type}|${date}|${categoryId}`
    const flow = flows.get(flowKey)
    if (flow) {
      flow.amount = sum([flow.amount, amount])
      flow.count++
    } else flows.set(flowKey, { type, date, categoryId, amount, count: 1 })
  }
  return { flows: [...flows.values()], moves: [...moves.values()] }
}
