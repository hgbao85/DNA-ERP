import { describe, expect, it } from 'vitest'
import type { MaterialShortageRow } from '../../../services/materials-shortage-api'
import { filterRows, isPoolRow, negativeStockNote, NEGATIVE_STOCK_TEXT, poolSubline, summaryText } from './thieuVatTuModel'

const mk = (over: Partial<MaterialShortageRow>): MaterialShortageRow => ({
  key: 'k', materialId: 'm', code: 'VT-01', name: 'Vật tư', unit: 'cây', stockLengthMm: null, spec: null, groupName: null,
  onHand: 0, incomingOrdered: 0, overdueOrdered: 0, incomingNotOrdered: 0, demandInHorizon: 0, firstShortDay: null, shortQty: 0,
  timeline: [], lenhs: [], ...over,
})

describe('dòng tồn chung ở "Thiếu theo ngày" (AC18, AC22-AC25)', () => {
  it('AC18: negativeStock → chữ "Tồn chung âm — kho đếm lại"; không âm → rỗng', () => {
    expect(negativeStockNote({ negativeStock: true })).toBe('Tồn chung âm — kho đếm lại')
    expect(NEGATIVE_STOCK_TEXT).toBe('Tồn chung âm — kho đếm lại')
    expect(negativeStockNote({ negativeStock: false })).toBe('')
    expect(negativeStockNote({})).toBe('')
  })

  it('AC22: dòng phụ có tên xưởng + đơn vị kg / cái / tấm', () => {
    expect(poolSubline({ pool: 'TON_CHUNG_RA', warehouseName: 'Phú An', unit: 'kg' })).toBe('Tồn chung · Phú An · tính theo kg')
    expect(poolSubline({ pool: 'TON_CHUNG_RA', warehouseName: 'Phú An', unit: 'cái' })).toBe('Tồn chung · Phú An · tính theo cái')
    expect(poolSubline({ pool: 'TON_CHUNG_VAO', warehouseName: 'Phước An', unit: 'tấm' })).toBe('Tồn chung · Phước An · tính theo tấm')
  })

  it('dòng tồn chung thiếu tên xưởng / đơn vị → bỏ phần thiếu, không in "null"', () => {
    expect(poolSubline({ pool: 'TON_CHUNG_RA', warehouseName: null, unit: 'kg' })).toBe('Tồn chung · tính theo kg')
    expect(poolSubline({ pool: 'TON_CHUNG_RA', warehouseName: 'Phú An', unit: '' })).toBe('Tồn chung · Phú An')
  })

  it('dòng LENH hoặc BE cũ (không có pool) → không có dòng phụ, không phải dòng tồn chung', () => {
    expect(poolSubline({ pool: 'LENH', warehouseName: null, unit: 'cây' })).toBe('')
    expect(poolSubline({ warehouseName: 'Phú An', unit: 'cây' })).toBe('')
    expect(isPoolRow({ pool: 'LENH' })).toBe(false)
    expect(isPoolRow({})).toBe(false)
    expect(isPoolRow({ pool: 'TON_CHUNG_RA' })).toBe(true)
    expect(isPoolRow({ pool: 'TON_CHUNG_VAO' })).toBe(true)
  })

  it('"chỉ dòng thiếu" giữ dòng tồn chung âm dù chưa có ngày thiếu; bỏ dòng không thiếu không âm', () => {
    const rows = [
      mk({ code: 'NEG', pool: 'TON_CHUNG_RA', negativeStock: true, firstShortDay: null }),
      mk({ code: 'SHORT', firstShortDay: '2026-12-09' }),
      mk({ code: 'OK' }),
    ]
    expect(filterRows(rows, true, '').map((r) => r.code)).toEqual(['NEG', 'SHORT'])
    expect(filterRows(rows, false, '').map((r) => r.code)).toEqual(['NEG', 'SHORT', 'OK'])
  })

  it('summaryText đếm dòng tồn chung âm; có thiếu → thêm đuôi', () => {
    const rows = [
      mk({ code: 'A', firstShortDay: '2026-12-11' }),
      mk({ code: 'B', firstShortDay: '2026-12-09' }),
      mk({ code: 'NEG', pool: 'TON_CHUNG_RA', negativeStock: true }),
    ]
    expect(summaryText(rows, 14)).toBe('2 vật tư sẽ thiếu trong 14 ngày tới · sớm nhất 09/12 · 1 dòng tồn chung âm — kho đếm lại')
  })

  it('summaryText không có dòng thiếu nhưng có dòng âm → câu không thiếu kèm số dòng âm', () => {
    const rows = [mk({ code: 'NEG', negativeStock: true }), mk({ code: 'NEG2', negativeStock: true })]
    expect(summaryText(rows, 7)).toBe('Không có vật tư nào thiếu trong 7 ngày tới. 2 dòng tồn chung âm — kho đếm lại.')
  })

  it('summaryText không âm, không thiếu → câu cũ không đuôi', () => {
    expect(summaryText([mk({})], 14)).toBe('Không có vật tư nào thiếu trong 14 ngày tới.')
  })
})
