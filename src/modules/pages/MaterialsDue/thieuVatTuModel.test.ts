import { describe, expect, it } from 'vitest'
import type { MaterialShortageRow } from '../../../services/materials-shortage-api'
import { filterRows, isFreshFor, materialSubline, overdueText, qtyWithUnit, shortTone, summaryText } from './thieuVatTuModel'

const mk = (over: Partial<MaterialShortageRow>): MaterialShortageRow => ({
  key: 'k', materialId: 'm', code: 'VT-01', name: 'Sắt hộp', unit: 'cây', stockLengthMm: null, spec: null, groupName: null,
  onHand: 0, incomingOrdered: 0, overdueOrdered: 0, incomingNotOrdered: 0, demandInHorizon: 0, firstShortDay: null, shortQty: 0, timeline: [], lenhs: [], ...over,
})

describe('shortTone', () => {
  it('≤ hôm nay + 2 đỏ đậm, sau đó cam, không thiếu thì none', () => {
    expect(shortTone('2026-12-02', '2026-12-03')).toBe('urgent')
    expect(shortTone('2026-12-05', '2026-12-03')).toBe('urgent')
    expect(shortTone('2026-12-06', '2026-12-03')).toBe('soon')
    expect(shortTone('2027-01-02', '2026-12-30')).toBe('soon')
    expect(shortTone(null, '2026-12-03')).toBe('none')
  })
})

describe('filterRows', () => {
  const rows = [mk({ code: 'A1', name: 'Ống thép', firstShortDay: '2026-12-04', shortQty: 3 }), mk({ code: 'B2', name: 'Đinh vít' })]
  it('chỉ vật tư thiếu', () => {
    expect(filterRows(rows, true, '').map((r) => r.code)).toEqual(['A1'])
    expect(filterRows(rows, false, '')).toHaveLength(2)
  })
  it('tìm không phân biệt dấu / hoa thường', () => {
    expect(filterRows(rows, false, 'dinh').map((r) => r.code)).toEqual(['B2'])
    expect(filterRows(rows, false, 'ONG').map((r) => r.code)).toEqual(['A1'])
    expect(filterRows(rows, false, 'b2')).toHaveLength(1)
  })
})

describe('summaryText', () => {
  it('có thiếu: đếm + ngày sớm nhất', () => {
    const rows = [mk({ firstShortDay: '2026-12-09' }), mk({ firstShortDay: '2026-12-05' }), mk({})]
    expect(summaryText(rows, 14)).toBe('2 vật tư sẽ thiếu trong 14 ngày tới · sớm nhất 05/12')
  })
  it('không thiếu', () => {
    expect(summaryText([mk({})], 7)).toBe('Không có vật tư nào thiếu trong 7 ngày tới.')
  })
  it('đếm vật tư có hàng đặt quá hạn nhập', () => {
    const rows = [mk({ firstShortDay: '2026-12-05', overdueOrdered: 2 }), mk({ overdueOrdered: 1 }), mk({})]
    expect(summaryText(rows, 14)).toBe('1 vật tư sẽ thiếu trong 14 ngày tới · sớm nhất 05/12 · 2 vật tư có hàng đặt quá hạn nhập')
    expect(summaryText([mk({ overdueOrdered: 1 })], 7)).toBe('Không có vật tư nào thiếu trong 7 ngày tới. 1 vật tư có hàng đặt quá hạn nhập.')
  })
})

describe('định dạng / dữ liệu mới', () => {
  it('materialSubline và qtyWithUnit', () => {
    expect(materialSubline({ stockLengthMm: 6000, spec: '40x40' })).toBe('6.000 mm · 40x40')
    expect(materialSubline({ stockLengthMm: null, spec: null })).toBe('')
    expect(qtyWithUnit(1250.5, 'kg')).toBe('1.250,5 kg')
    expect(qtyWithUnit(3, 'cây')).toBe('3 cây')
  })
  it('overdueText chỉ hiện khi có quá hạn', () => {
    expect(overdueText({ overdueOrdered: 0, unit: 'cây' })).toBe('')
    expect(overdueText({ overdueOrdered: 4, unit: 'cây' })).toBe('4 cây quá hạn nhập')
  })
  it('isFreshFor so horizonDays', () => {
    const d = { today: '2026-12-03', horizonDays: 14, rows: [], notes: [] }
    expect(isFreshFor(d, 14)).toBe(true)
    expect(isFreshFor(d, 30)).toBe(false)
    expect(isFreshFor(null, 14)).toBe(false)
  })
})
