import { describe, expect, it } from 'vitest'
import { calculate } from './calc'
import { MAX_AMOUNT, parseDigits } from './money'

const sum = (value: number) => ({ kind: 'expression', value })
const error = (text: string) => ({ kind: 'invalid', error: expect.stringContaining(text) })

describe('plain numbers', () => {
  it('reads them exactly as the amount field always has', () => {
    for (const input of [
      '',
      '0',
      '25000',
      '25.000',
      'Rp 25.000',
      '25,000.00',
      '25.000,50',
      'Rp 25.000,-',
      'Rp25.000.-',
      'abc12',
      '99999999999999',
      '12000=',
    ])
      expect(calculate(input), input).toEqual({ kind: 'number', value: parseDigits(input) })
  })
})

describe('sums', () => {
  it.each([
    ['12.000+5000', 17_000],
    ['12.000+5000*2', 22_000],
    ['2*3+4*5', 26],
    ['100-10-20', 70],
    ['100/10/5', 2],
    ['1000+9000/3*2', 7_000],
    ['Rp 25.000 - 1.500', 23_500],
    ['Rp25.000,- + rp. 2.000', 27_000],
    ['25,000.00 + 1,000', 26_000],
    ['25.000,50 + 1.000', 26_000],
  ])('%s = %d', (input, value) => expect(calculate(input)).toEqual(sum(value)))

  it('accepts every spelling of the four operators', () => {
    for (const times of ['×', 'x', 'X', '*']) expect(calculate(`6${times}7`)).toEqual(sum(42))
    for (const over of ['÷', '/', ':']) expect(calculate(`42${over}6`)).toEqual(sum(7))
    for (const minus of ['-', '−', '–']) expect(calculate(`9${minus}2`)).toEqual(sum(7))
  })

  it('rounds only the final result, half away from zero', () => {
    expect(calculate('50000/3')).toEqual(sum(16_667))
    expect(calculate('50000/3*3')).toEqual(sum(50_000))
    expect(calculate('5/2')).toEqual(sum(3))
    expect(calculate('7/2')).toEqual(sum(4))
    expect(calculate('1/3+1/3+1/3')).toEqual(sum(1))
    expect(calculate('10/4+10/4')).toEqual(sum(5))
    expect(calculate('100/8-10')).toEqual(sum(3))
    expect(calculate('1/3')).toEqual(error('lebih dari nol'))
    expect(calculate('1/2')).toEqual(sum(1))
  })

  it('evaluates the part before an unfinished operator', () => {
    expect(calculate('12000+')).toEqual(sum(12_000))
    expect(calculate('12.000 + 5.000 ×')).toEqual(sum(17_000))
    expect(calculate('12000+-')).toEqual(sum(12_000))
  })

  it('handles a leading sign', () => {
    expect(calculate('+5000')).toEqual(sum(5_000))
    expect(calculate('-5000+12000')).toEqual(sum(7_000))
    expect(calculate('-5000')).toEqual(error('lebih dari nol'))
    expect(calculate('×5')).toEqual(error('belum bisa dibaca'))
  })

  it('rejects results that are not a positive amount', () => {
    expect(calculate('5000-5000')).toEqual(error('lebih dari nol'))
    expect(calculate('5000-6000')).toEqual(error('lebih dari nol'))
    expect(calculate('5000*0')).toEqual(error('lebih dari nol'))
    expect(calculate('-')).toEqual(error('belum bisa dibaca'))
  })

  it('rejects division by zero', () => {
    expect(calculate('5000/0')).toEqual(error('dibagi nol'))
    expect(calculate('5000+1÷0')).toEqual(error('dibagi nol'))
  })

  it('stays within the money limit', () => {
    expect(calculate(`${MAX_AMOUNT}+0`)).toEqual(sum(MAX_AMOUNT))
    expect(calculate(`${MAX_AMOUNT}+1`)).toEqual(error('terlalu besar'))
    expect(calculate('999999999999*999999999999')).toEqual(error('terlalu besar'))
    // Too many digits must not be cut off and then divided into something that looks plausible.
    expect(calculate('99999999999999/100')).toEqual(error('terlalu besar'))
    // Exact even when the intermediate product is far past Number.MAX_SAFE_INTEGER.
    expect(calculate('999999999999*999999999999/999999999999')).toEqual(sum(MAX_AMOUNT))
  })

  it('refuses decimal factors instead of silently truncating them', () => {
    for (const input of ['50000*1,5', '50000×1.5', '2,5x4', '50000/0,5', '1.000+2*1,05'])
      expect(calculate(input), input).toEqual(error('angka bulat'))
    expect(calculate('12.000*2')).toEqual(sum(24_000))
    expect(calculate('25,000.00*2')).toEqual(sum(50_000))
  })

  it('rejects garbage without running it', () => {
    for (const input of ['12+abc', 'alert(1)+1', '1+(2*3)', '12**2', '12++5', '1e3+1', 'x', '=+', 'Rp+1000'])
      expect(calculate(input), input).toMatchObject({ kind: 'invalid' })
  })
})
