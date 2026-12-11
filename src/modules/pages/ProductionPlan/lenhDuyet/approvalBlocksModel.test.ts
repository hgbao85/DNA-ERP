import { describe, expect, it, vi } from 'vitest'
import {
  chunk, createTtlCache, estimateNote, filterCapacityWarnings, mergeCapacityResults,
  missingLoadText, otherPendingText, previewState, relabelPhoi, rowKey,
  visibleRows, canCollapse, rowsSummaryText, toggleRowsText,
} from './approvalBlocksModel'
import type { CapacityWarning } from '../../../../services/production-capacity-api'

const w = (stage: CapacityWarning['stage'], message: string, day = '2026-12-11'): CapacityWarning => ({
  groupKind: 'WORKSHOP', groupCode: 'X', groupName: 'X', stage, stageLabel: stage, day, cont: 2, capacity: 1.3, itemIds: [], message,
})

describe('approvalBlocksModel', () => {
  it('chia lô tối đa 50', () => {
    const lots = chunk(Array.from({ length: 120 }, (_, i) => i))
    expect(lots.map((l) => l.length)).toEqual([50, 50, 20])
    expect(chunk([])).toEqual([])
  })

  it('chỉ giữ Phôi / Đóng gói và đổi tiền tố', () => {
    const out = filterCapacityWarnings([w('PHOI', 'Phôi · ngày 11 vượt'), w('HAN', 'Hàn · x'), w('DONG_GOI', 'Đóng gói · y'), w('SON', 's')])
    expect(out.map((x) => x.message)).toEqual(['Cắt (Phôi) · ngày 11 vượt', 'Đóng gói · y'])
    expect(relabelPhoi('Hàn · Phôi · z')).toBe('Hàn · Phôi · z')
  })

  it('gộp lô: bỏ cảnh báo trùng và SKU thiếu cont trùng', () => {
    const r = mergeCapacityResults([
      { warnings: [w('PHOI', 'Phôi · a')], missingLoadCont: [{ itemId: '1', displayCode: 'L', skuCode: 'S1' }] },
      { warnings: [w('PHOI', 'Phôi · a')], missingLoadCont: [{ itemId: '2', displayCode: 'L', skuCode: 'S1' }] },
    ])
    expect(r.warnings).toHaveLength(1)
    expect(r.missingSkuCodes).toEqual(['S1'])
    expect(missingLoadText('S1')).toBe('Chưa tính được cont cho SKU S1: chưa có số bộ / cont')
  })

  it('khoá dòng gồm nguồn và chỉ số: cùng vật tư + quy cách vẫn khác khoá', () => {
    const r = { materialId: 'm1', spec: null, source: 'VAT_TU_TP' } as never
    const r2 = { materialId: 'm1', spec: null, source: 'TON_CHUNG' } as never
    expect(rowKey(r, 0)).not.toBe(rowKey(r2, 1))
    expect(rowKey(r, 0)).not.toBe(rowKey(r, 1))
  })

  it('câu lệnh khác đang chờ', () => {
    expect(otherPendingText({ otherPendingLenhCodes: [] })).toBeNull()
    expect(otherPendingText({ otherPendingLenhCodes: ['A', 'B'] })).toBe('Chưa trừ 2 lệnh khác đang chờ duyệt cùng dùng vật tư này: A, B')
  })

  it('cắt dòng: mặc định 8, mở rộng thì hết; ít dòng không cần nút', () => {
    const rows = Array.from({ length: 54 }, (_, i) => i)
    expect(visibleRows(rows, false)).toHaveLength(8)
    expect(visibleRows(rows, false)[0]).toBe(0)
    expect(visibleRows(rows, true)).toHaveLength(54)
    expect(visibleRows([1, 2, 3], false)).toHaveLength(3)
    expect(canCollapse(8)).toBe(false)
    expect(canCollapse(9)).toBe(true)
    expect(rowsSummaryText(54)).toBe('54 vật tư phải mua thêm')
    expect(toggleRowsText(54, false)).toBe('Xem hết 54 dòng')
    expect(toggleRowsText(54, true)).toBe('Thu gọn')
  })

  it('ghi chú ước tính có giờ HH:mm', () => {
    expect(estimateNote(new Date(2026, 11, 10, 9, 5).toISOString())).toBe('Ước tính lúc 09:05, tồn có thể đổi trước khi duyệt')
  })

  it('previewState: đủ chỉ khi allEnough, không dòng, không lỗi', () => {
    const base = { piId: '1', displayCode: 'L', computedAt: '', recheckWorkshopNote: null }
    expect(previewState({ ...base, nonSteel: { rows: [], errors: [], allEnough: true } }).showEnough).toBe(true)
    expect(previewState({ ...base, nonSteel: { rows: [], errors: [{ skuCode: 'S', source: null, message: 'm' }], allEnough: true } }).showEnough).toBe(false)
  })

  it('cache 60 giây: lần 2 không gọi lại, quá hạn thì gọi lại, lỗi không giữ', async () => {
    let t = 0
    const cache = createTtlCache<number>(60_000, () => t)
    const load = vi.fn(async () => 1)
    await cache.get('a', load)
    t = 59_000
    await cache.get('a', load)
    expect(load).toHaveBeenCalledTimes(1)
    t = 61_000
    await cache.get('a', load)
    expect(load).toHaveBeenCalledTimes(2)
    const bad = vi.fn(async () => { throw new Error('x') })
    await expect(cache.get('b', bad)).rejects.toThrow()
    await new Promise((r) => setTimeout(r, 0))
    await expect(cache.get('b', bad)).rejects.toThrow()
    expect(bad).toHaveBeenCalledTimes(2)
  })
})
