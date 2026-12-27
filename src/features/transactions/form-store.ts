import type { Transaction, TxType } from '../../domain/types'
import { createStore } from '../../ui/store'

export interface TxFormRequest {
  mode: 'new' | 'edit' | 'duplicate'
  tx?: Transaction
  type?: TxType
  walletId?: string
}

export const txFormStore = createStore<TxFormRequest | null>(null)
export const openTxForm = (request: TxFormRequest = { mode: 'new' }) => txFormStore.set(request)
export const actionStore = createStore<Transaction | null>(null)
