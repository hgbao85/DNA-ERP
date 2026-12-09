import { describe, expect, it } from 'vitest'
import { functionLines, statsButtonLabel, statsModalTitle } from './usersFunctionLines'

describe('cột Chức năng tách dòng', () => {
  it('chức năng, nhập thay và kho nằm 3 dòng riêng', () => {
    expect(functionLines({ main: ['Quản lý vật tư', 'Mua hàng'], stats: 'Phôi, Hàn', warehouse: 'Kho Phụ kiện' })).toEqual([
      'Quản lý vật tư, Mua hàng', 'Nhập thay: Phôi, Hàn', 'Kho Phụ kiện',
    ])
  })
  it('bỏ dòng không có', () => {
    expect(functionLines({ main: [], stats: 'Phôi', warehouse: null })).toEqual(['Nhập thay: Phôi'])
    expect(functionLines({ main: ['Sales'], stats: null, warehouse: null })).toEqual(['Sales'])
  })
  it('không có gì thì hiện dấu gạch', () => {
    expect(functionLines({ main: [], stats: null, warehouse: null })).toEqual(['—'])
  })
})

describe('nút và hộp theo loại tài khoản', () => {
  it('công nhân: Xưởng', () => {
    expect(statsButtonLabel(true)).toBe('Xưởng')
    expect(statsModalTitle(true)).toBe('Xưởng của công nhân')
  })
  it('tài khoản thường: Nhập thay', () => {
    expect(statsButtonLabel(false)).toBe('Nhập thay')
    expect(statsButtonLabel(undefined)).toBe('Nhập thay')
    expect(statsModalTitle(false)).toBe('Nhập sản lượng thay công nhân')
  })
})
