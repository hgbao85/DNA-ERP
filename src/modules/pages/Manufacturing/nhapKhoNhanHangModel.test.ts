import { describe, expect, it } from 'vitest'
import { receiveQtyIssue } from './nhapKhoNhanHangModel'

describe('receiveQtyIssue', () => {
  it('hàng đếm, không quy đổi, Ô1 = 4,5: báo đỏ "phải là số nguyên" (khoá nút)', () => {
    const r = receiveQtyIssue({ countable: true, hasConversion: false, total: 4.5, unit: 'Cái' })
    expect(r?.level).toBe('error')
    expect(r?.message).toContain('phải là số nguyên')
  })
  it('hàng đếm, có Ô2 = 3: chuyển sang cảnh báo vàng (không khoá)', () => {
    const r = receiveQtyIssue({ countable: true, hasConversion: true, total: 13.5, unit: 'Hộp', rate: 4.5, supplierUnit: 3 })
    expect(r?.level).toBe('warn')
    expect(r?.message).toBe('Số nhận quy ra 13,5 Hộp không nguyên (4,5 × 3). Hàng tính theo Hộp nên tồn kho phải là số nguyên: kiểm đếm lại hàng thật.')
  })
  it('kg gõ 4,5: không hiện gì', () => {
    expect(receiveQtyIssue({ countable: false, hasConversion: false, total: 4.5, unit: 'Kg' })).toBeNull()
  })
  it('hàng đếm số nguyên hoặc chưa nhập: không hiện gì', () => {
    expect(receiveQtyIssue({ countable: true, hasConversion: false, total: 1053, unit: 'Cái' })).toBeNull()
    expect(receiveQtyIssue({ countable: true, hasConversion: false, total: 0, unit: 'Cái' })).toBeNull()
  })
})
