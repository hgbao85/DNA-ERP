import { describe, expect, it } from 'vitest'
import { countableUnitsError, isCountableUnitIn, parseCountableUnits } from './useCountableUnits'

describe('parseCountableUnits', () => {
  it('cắt trắng, bỏ rỗng, bỏ trùng không phân biệt hoa thường', () => {
    expect(parseCountableUnits('Cái, cái ,Gói;  ; Tấm\nCon')).toEqual(['Cái', 'Gói', 'Tấm', 'Con'])
  })
  it('gộp khoảng trắng giữa chữ, giữ dấu', () => {
    expect(parseCountableUnits('Cây   con, Cay')).toEqual(['Cây con', 'Cay'])
  })
  it('rỗng -> []', () => {
    expect(parseCountableUnits('  , ')).toEqual([])
  })
})

describe('countableUnitsError', () => {
  it('hợp lệ và rỗng -> null', () => {
    expect(countableUnitsError('Cái, Con')).toBeNull()
    expect(countableUnitsError('')).toBeNull()
  })
  it('đơn vị quá 20 ký tự', () => {
    expect(countableUnitsError('a'.repeat(21))).toMatch(/dài quá 20/)
  })
  it('quá 60 mục', () => {
    const text = Array.from({ length: 61 }, (_, i) => `d${i}`).join(',')
    expect(countableUnitsError(text)).toMatch(/tối đa 60/)
  })
})

describe('isCountableUnitIn', () => {
  it('so hoa thường, giữ dấu', () => {
    expect(isCountableUnitIn(' CÁI ', ['Cái'])).toBe(true)
    expect(isCountableUnitIn('Cai', ['Cái'])).toBe(false)
    expect(isCountableUnitIn('Kg', ['Cái'])).toBe(false)
    expect(isCountableUnitIn(null, ['Cái'])).toBe(false)
  })
})
