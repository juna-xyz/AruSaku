import type { Transaction, TxFields, TxType } from '../../domain/types'
import { createStore } from '../../ui/store'

export type TxFormRequest =
  | { mode: 'new'; type?: TxType; walletId?: string }
  | { mode: 'edit'; tx: Transaction }
  /** Starts from another transaction or a favourite, dated now. */
  | { mode: 'copy'; tx: TxFields }

export const txFormStore = createStore<TxFormRequest | null>(null)
export const openTxForm = (request: TxFormRequest = { mode: 'new' }) => txFormStore.set(request)
export const actionStore = createStore<Transaction | null>(null)
