import type { Category, CategoryKind, Wallet } from '../domain/types'

// Fixed ids and zero timestamps, so defaults from two devices merge as identical records.
const category = (id: string, name: string, kind: CategoryKind, icon: string, color: string): Category => ({
  id,
  name,
  kind,
  icon,
  color,
  archived: false,
  createdAt: 0,
  updatedAt: 0,
})

export const defaultCategories = () => [
  category('cat-makanan', 'Makanan', 'expense', 'food', '#b35c44'),
  category('cat-transportasi', 'Transportasi', 'expense', 'bus', '#56708a'),
  category('cat-belanja', 'Belanja', 'expense', 'bag', '#c08a2e'),
  category('cat-pendidikan', 'Pendidikan', 'expense', 'study', '#3f7f7a'),
  category('cat-hiburan', 'Hiburan', 'expense', 'game', '#7d5a6e'),
  category('cat-tagihan', 'Tagihan', 'expense', 'bill', '#7a7f3a'),
  category('cat-kesehatan', 'Kesehatan', 'expense', 'health', '#b0586a'),
  category('cat-lainnya', 'Lainnya', 'expense', 'more', '#6b6f6c'),
  category('cat-gaji', 'Gaji', 'income', 'money', '#2f6b4f'),
  category('cat-uang-saku', 'Uang Saku', 'income', 'coins', '#3f7f7a'),
  category('cat-lainnya-masuk', 'Lainnya', 'income', 'more', '#6b6f6c'),
]

export const defaultWallets = (): Wallet[] => [
  {
    id: 'wallet-tunai',
    name: 'Tunai',
    kind: 'cash',
    icon: 'cash',
    color: '#2f6b4f',
    openingBalance: 0,
    archived: false,
    createdAt: 0,
    updatedAt: 0,
  },
]
