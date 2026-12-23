import { describe, expect, it } from 'vitest'
import { fmtQtyDisplay, remainTotalNote } from './numberFormat'
import { shortQtyText } from '../modules/pages/MaterialsDue/thieuVatTuModel'
import { materialRemainText } from '../modules/pages/Boss/bossModel'
import type { BossMaterialDueRow } from '../services/boss-api'

describe('fmtQtyDisplay', () => {
  it('vật tư đếm làm tròn lên, vật tư khác giữ lẻ', () => {
    expect(fmtQtyDisplay(1053.57, true)).toBe('1.054')
    expect(fmtQtyDisplay(1053.57, false)).toBe('1.053,57')
    expect(fmtQtyDisplay(3.00000001, true)).toBe('3')
    expect(fmtQtyDisplay(0.24, true)).toBe('1')
    expect(fmtQtyDisplay(10.4, true, 4, 'Cái')).toBe('11 Cái')
    expect(fmtQtyDisplay(null, true)).toBe('—')
    // 23/12: bỏ phần lố < 0,001 trên số nguyên dương; số thực không được làm 2,001 thành 2
    expect(fmtQtyDisplay(2.0001, true)).toBe('2')
    expect(fmtQtyDisplay(2.0009, true)).toBe('2')
    expect(fmtQtyDisplay(2.001, true)).toBe('3')
    expect(fmtQtyDisplay(1000.001, true)).toBe('1.001')
    expect(fmtQtyDisplay(0.0009, true)).toBe('1')
  })
})

describe('remainTotalNote', () => {
  const base = { remainingQty: 0.24, unit: 'cuộn' }
  it('roundUp + có từ 2 dòng: nhãn tổng đã làm tròn lên', () => {
    expect(remainTotalNote({ ...base, roundUp: true, materialRemainingTotal: 3.1 })).toBe('cả vật tư còn thiếu 4 cuộn')
  })
  it('roundUp false hoặc BE cũ: không nhãn', () => {
    expect(remainTotalNote({ ...base, roundUp: false, materialRemainingTotal: 3.1 })).toBeNull()
    expect(remainTotalNote({ ...base })).toBeNull()
  })
  it('1 dòng đã nguyên: không nhãn; 1 dòng lẻ: có nhãn', () => {
    expect(remainTotalNote({ remainingQty: 3, unit: 'cái', roundUp: true, materialRemainingTotal: 3 })).toBeNull()
    expect(remainTotalNote({ ...base, roundUp: true, materialRemainingTotal: 0.24 })).toBe('cả vật tư còn thiếu 1 cuộn')
  })
})

describe('shortQtyText (dòng tổng Thiếu vật tư cả xưởng)', () => {
  it('roundUp làm tròn lên; không thì giữ lẻ', () => {
    expect(shortQtyText({ shortQty: 1053.57, unit: 'Cái', roundUp: true })).toBe('1.054 Cái')
    expect(shortQtyText({ shortQty: 1053.57, unit: 'Cái', roundUp: false })).toBe('1.053,57 Cái')
    expect(shortQtyText({ shortQty: 2.6, unit: 'kg' })).toBe('2,6 kg')
  })
})

describe('materialRemainText (Xem nhanh Giám đốc)', () => {
  const row = (over: Partial<BossMaterialDueRow>): BossMaterialDueRow => ({
    materialName: 'Sơn', unit: 'cuộn', remainingQty: 0.24, lenhCode: 'L1', deadline: '2026-12-25', daysLeft: 1, ordered: true, ...over,
  })
  it('giữ lẻ từng dòng, thêm tổng khi vật tư đếm', () => {
    expect(materialRemainText(row({ roundUp: true, materialRemainingTotal: 3.1 }))).toBe('Còn thiếu 0,24 cuộn (cả vật tư còn thiếu 4 cuộn)')
    expect(materialRemainText(row({ unit: 'kg', roundUp: false, materialRemainingTotal: 3.1 }))).toBe('Còn thiếu 0,24 kg')
    expect(materialRemainText(row({}))).toBe('Còn thiếu 0,24 cuộn')
  })
})
