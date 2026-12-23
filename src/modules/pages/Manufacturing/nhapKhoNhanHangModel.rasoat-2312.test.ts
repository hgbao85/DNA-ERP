import { describe, expect, it } from 'vitest'
import { receiveQtyIssue } from './nhapKhoNhanHangModel'

// Rà soát 23/12 lỗi 3: quy đổi = 1 (ô tỷ lệ hoặc ô số theo đơn vị bên bán) thì không có phép nhân thật -> chặn như không quy đổi.
describe('receiveQtyIssue - lỗi 3: quy đổi bằng 1 coi như không quy đổi', () => {
  const base = { countable: true, hasConversion: true, unit: 'Cái' }

  it('Ô1 4,06 x Ô2 1 -> error, khoá nút', () => {
    const r = receiveQtyIssue({ ...base, total: 4.06, rate: 4.06, supplierUnit: 1 })
    expect(r?.level).toBe('error')
    expect(r?.message).toContain('phải là số nguyên (đang nhập 4,06)')
  })

  it('Ô1 1 x Ô2 4,06 -> error', () => {
    const r = receiveQtyIssue({ ...base, total: 4.06, rate: 1, supplierUnit: 4.06 })
    expect(r?.level).toBe('error')
    expect(r?.message).toContain('phải là số nguyên (đang nhập 4,06)')
  })

  it('Ô2 = 1,00001 (làm tròn 4 số lẻ = 1) -> error', () => {
    const r = receiveQtyIssue({ ...base, total: 4.5, rate: 4.5, supplierUnit: 1.00001 })
    expect(r?.level).toBe('error')
  })

  // không hồi quy
  it('quy đổi thật 4,5 x 3 = 13,5 vẫn chỉ cảnh báo', () => {
    const r = receiveQtyIssue({ ...base, total: 13.5, rate: 4.5, supplierUnit: 3 })
    expect(r?.level).toBe('warn')
  })

  it('quy đổi ra số nguyên -> không vấn đề; hàng không đếm -> không vấn đề', () => {
    expect(receiveQtyIssue({ ...base, total: 5, rate: 1, supplierUnit: 5 })).toBeNull()
    expect(receiveQtyIssue({ ...base, countable: false, total: 4.06, rate: 4.06, supplierUnit: 1 })).toBeNull()
  })

  it('không quy đổi, số lẻ -> error (giữ)', () => {
    expect(receiveQtyIssue({ ...base, hasConversion: false, total: 4.06 })?.level).toBe('error')
  })
})
