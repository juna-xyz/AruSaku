/** Money is always an integer number of Rupiah. */
export const MAX_AMOUNT = 999_999_999_999

/** A transaction amount: positive, whole, within range. */
export const isAmount = (n: unknown): n is number => isMoney(n) && n > 0

/** A signed balance-like value. */
export const isMoney = (n: unknown): n is number =>
  Number.isSafeInteger(n) && Math.abs(n as number) <= MAX_AMOUNT

/** Addition that refuses to silently lose precision. */
export function sum(values: Iterable<number>): number {
  let total = 0
  for (const value of values) {
    total += value
    if (!Number.isSafeInteger(total)) throw new RangeError('Jumlah melebihi batas aman perhitungan')
  }
  return total
}

const currency = { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 } as const
const full = new Intl.NumberFormat('id-ID', { ...currency, maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('id-ID', { ...currency, notation: 'compact', maximumFractionDigits: 1 })
const digits = new Intl.NumberFormat('id-ID')

export const formatIDR = (n: number, short = false) =>
  (short && Math.abs(n) >= 1_000_000 ? compact : full).format(n)

export const formatDigits = (n: number) => digits.format(n)

/** Reads the digits of a typed amount ("Rp 25.000" → 25000); validation rejects oversized values. */
export const parseDigits = (input: string) =>
  // A pasted ",00" or "25,000.00" tail is a decimal part, not two more digits.
  Number(
    input
      .replace(/(,\d{3})\.\d{1,2}(?!\d)\D*$/, '$1')
      .replace(/,\d{1,2}(?!\d)\D*$/, '')
      .replace(/\D/g, '')
      .slice(0, 13),
  )
