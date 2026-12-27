/** The amount field's inline calculator. Its own tiny parser: typed text is never evaluated as code. */
import { MAX_AMOUNT, parseDigits } from './money'

export type CalcResult =
  /** No operator: an ordinary typed amount (0 when empty). */
  | { kind: 'number'; value: number }
  /** A sum that works out to a valid amount. */
  | { kind: 'expression'; value: number }
  | { kind: 'invalid'; error: string }

const OPERATOR = /([+\-−–×xX*÷/:])/
const ADDITIVE = /^[+\-−–]$/
const DIVIDE = /^[÷/:]$/
// A comma or dot followed by one or two digits that are not all zero.
const FRACTION = /[.,](?:\d?[1-9]|[1-9]0)(?!\d)/

const invalid = (error: string): CalcResult => ({ kind: 'invalid', error })
const UNREADABLE = 'Hitungan belum bisa dibaca'

export function calculate(input: string): CalcResult {
  // ",-" is price notation ("Rp 25.000,-"), not a subtraction.
  const text = input.replace(/[.,]-(?!\s*\d)/g, '')
  if (!OPERATOR.test(text)) return { kind: 'number', value: parseDigits(text) }

  // Even positions are numbers, odd positions the operators between them.
  const parts = text.split(OPERATOR).map((part) => part.trim())
  // An operator with nothing after it is still being typed.
  while (parts.length > 1 && !parts.at(-1)) parts.splice(-2)

  // Exact fractions: 50.000 / 3 * 3 must give 50.000 back, and halves must round correctly.
  let total = 0n
  let totalOver = 1n
  let term = 0n
  let termOver = 1n
  for (let i = 0; i < parts.length; i += 2) {
    const operator = parts[i - 1] ?? '+'
    // "-5000" or "+5000": a leading sign has no number on its left.
    if (i === 0 && !parts[0] && ADDITIVE.test(parts[1] ?? '')) continue

    const digits = parts[i]!.replace(/^rp\.?\s*/i, '')
    if (!/^\d[\d.,\s]*$/.test(digits)) return invalid(UNREADABLE)
    const value = parseDigits(digits)
    if (value > MAX_AMOUNT) return invalid('Nominal terlalu besar')
    const n = BigInt(value)

    // parseDigits drops decimals, which would silently turn "× 1,5" into "× 1".
    const factor = [operator, parts[i + 1]].some((op) => op && !ADDITIVE.test(op))
    if (factor && FRACTION.test(digits)) return invalid('Kali dan bagi hanya untuk angka bulat')

    if (ADDITIVE.test(operator)) {
      total = total * termOver + term * totalOver
      totalOver *= termOver
      term = operator === '+' ? n : -n
      termOver = 1n
    } else if (DIVIDE.test(operator)) {
      if (!n) return invalid('Tidak bisa dibagi nol')
      termOver *= n
    } else term *= n
  }
  total = total * termOver + term * totalOver
  totalOver *= termOver

  // Half away from zero; anything at or below zero is rejected anyway.
  if (total <= 0n) return invalid('Hasil harus lebih dari nol')
  const rounded = (total * 2n + totalOver) / (totalOver * 2n)
  if (!rounded) return invalid('Hasil harus lebih dari nol')
  if (rounded > BigInt(MAX_AMOUNT)) return invalid('Nominal terlalu besar')
  return { kind: 'expression', value: Number(rounded) }
}
