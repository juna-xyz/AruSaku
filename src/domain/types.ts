import type { ISODate } from '../lib/date'

export type TxType = 'income' | 'expense' | 'transfer'
export type WalletKind = 'cash' | 'bank' | 'ewallet' | 'savings' | 'custom'
export type CategoryKind = 'income' | 'expense'
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly'

interface Record_ {
  id: string
  createdAt: number
  updatedAt: number
}

export interface Wallet extends Record_ {
  name: string
  kind: WalletKind
  icon: string
  color: string
  openingBalance: number
  archived: boolean
}

export interface Category extends Record_ {
  name: string
  kind: CategoryKind
  icon: string
  color: string
  archived: boolean
}

export interface TxFields {
  type: TxType
  amount: number
  walletId: string
  toWalletId?: string
  categoryId?: string
  note: string
}

export interface Transaction extends Record_, TxFields {
  date: ISODate
  time: string
  /** 0 while active, otherwise the moment it was moved to the recycle bin. */
  deletedAt: number
  recurringId?: string
  /** `recurringId:date`, unique so an occurrence can never be created twice. */
  occurrenceKey?: string
}

/** A favourite: the fields of a transaction the user records often. */
export interface Template extends Record_, TxFields {
  name: string
}

export interface Budget {
  id: string
  /** A category id, or `*` for the overall monthly limit. */
  categoryId: string
  /** Applies from this month onward until a newer entry exists. */
  periodKey: string
  /** 0 removes the budget from this month onward. */
  amount: number
  updatedAt: number
}

export interface Goal extends Record_ {
  name: string
  target: number
  targetDate?: ISODate
  icon: string
  color: string
  archived: boolean
}

export interface GoalEntry extends Record_ {
  goalId: string
  /** Positive = set aside, negative = released. */
  amount: number
  date: ISODate
  note: string
}

export interface Recurring extends Record_, TxFields {
  frequency: Frequency
  startDate: ISODate
  /** How many occurrences have already been handled. */
  nextIndex: number
  endDate?: ISODate
  active: boolean
}
