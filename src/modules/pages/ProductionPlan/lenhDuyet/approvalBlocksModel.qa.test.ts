import { describe, expect, it, vi } from 'vitest'
import {
  CAPACITY_CHUNK_SIZE, TEXT, capacityErrorText, chunk, createTtlCache, filterCapacityWarnings, mergeCapacityResults,
  otherPendingText, previewState,
} from './approvalBlocksModel'
import type { CapacityCheckResult, CapacityWarning } from '../../../../services/production-capacity-api'
import type { ApprovalPreview } from '../../../../services/production-invoices-api'

const warn = (stage: CapacityWarning['stage'], message: string, day = '2026-12-15', groupCode = 'W1', capacity: number | null = 1.3): CapacityWarning => ({
  groupKind: 'WORKSHOP', groupCode, groupName: groupCode, stage, stageLabel: stage, day, cont: 2, capacity, itemIds: [], message,
})

describe('approvalBlocksModel QA', () => {
  it('AC-1.16: lệnh gộp 60 dòng -> 2 lô (50 + 10), gộp kết quả 2 lô giữ cảnh báo của cả hai', () => {
    const lots = chunk(Array.from({ length: 60 }, (_, i) => i))
    expect(CAPACITY_CHUNK_SIZE).toBe(50)
    expect(lots.map((l) => l.length)).toEqual([50, 10])
    const results: CapacityCheckResult[] = [
      { warnings: [warn('PHOI', 'Phôi · A', '2026-12-15')], missingLoadCont: [] },
      { warnings: [warn('DONG_GOI', 'Đóng gói · B', '2026-12-16', 'W2')], missingLoadCont: [] },
    ]
    expect(mergeCapacityResults(results).warnings.map((x) => x.message)).toEqual(['Cắt (Phôi) · A', 'Đóng gói · B'])
  })

  it('AC-1.16: đúng 50 dòng là 1 lô, 51 dòng là 2 lô', () => {
    expect(chunk(new Array(50).fill(0)).length).toBe(1)
    expect(chunk(new Array(51).fill(0)).map((l) => l.length)).toEqual([50, 1])
  })

  it('AC-1.6: dải ngày "15/12–17/12" trong câu BE giữ nguyên chữ', () => {
    const msg = 'Phôi · Xưởng 1 vượt 1,3 cont các ngày 15/12–17/12'
    const [out] = filterCapacityWarnings([warn('PHOI', msg)])
    expect(out.message).toBe('Cắt (Phôi) · Xưởng 1 vượt 1,3 cont các ngày 15/12–17/12')
  })

  it('AC-1.6: capacity null (chưa đặt năng lực) vẫn giữ cảnh báo và câu "N lệnh cùng chiếm ngày"', () => {
    const msg = 'Đóng gói · 3 lệnh cùng chiếm ngày 15/12'
    const out = filterCapacityWarnings([warn('DONG_GOI', msg, '2026-12-15', 'K1', null)])
    expect(out).toHaveLength(1)
    expect(out[0].capacity).toBeNull()
    expect(out[0].message).toBe(msg)
  })

  it('AC-1.7: chỉ có cảnh báo HAN / SON thì danh sách rỗng (hiện câu "không có ngày…")', () => {
    const out = filterCapacityWarnings([warn('HAN', 'Hàn · x'), warn('SON', 'Sơn · y')])
    expect(out).toEqual([])
    expect(TEXT.capacityNone).toBe('Không có ngày Cắt / Đóng gói nào vượt 1,3 cont')
  })

  it('ca biên: cùng ngày khác công đoạn / khác nhóm không bị coi là trùng', () => {
    const out = filterCapacityWarnings([
      warn('PHOI', 'Phôi · a'), warn('DONG_GOI', 'Đóng gói · a'), warn('PHOI', 'Phôi · a', '2026-12-15', 'W2'),
    ])
    expect(out).toHaveLength(3)
  })

  it('AC-1.8: thiếu số bộ / cont gộp nhiều lô bỏ trùng theo mã SKU', () => {
    const r = mergeCapacityResults([
      { warnings: [], missingLoadCont: [{ itemId: '1', displayCode: 'L', skuCode: 'S1' }, { itemId: '2', displayCode: 'L', skuCode: 'S2' }] },
      { warnings: [], missingLoadCont: [{ itemId: '3', displayCode: 'L', skuCode: 'S1' }] },
    ])
    expect(r.missingSkuCodes).toEqual(['S1', 'S2'])
  })

  it('ca biên: lỗi kiểm năng lực hiện câu "Chưa kiểm được năng lực: <câu lỗi>"', () => {
    expect(capacityErrorText('Hết thời gian chờ')).toBe('Chưa kiểm được năng lực: Hết thời gian chờ')
  })

  it('AC-1.13: lệnh khác đang chờ - 1 lệnh vẫn có câu, danh sách thiếu thì không có', () => {
    expect(otherPendingText({ otherPendingLenhCodes: ['LSX-9'] })).toBe('Chưa trừ 1 lệnh khác đang chờ duyệt cùng dùng vật tư này: LSX-9')
    expect(otherPendingText({ otherPendingLenhCodes: undefined as unknown as string[] })).toBeNull()
  })

  it('AC-1.3: có dòng thiếu thì không hiện "đủ" dù allEnough = true; không dòng không lỗi allEnough=false cũng không "đủ"', () => {
    const base = { piId: '1', displayCode: 'L', computedAt: '', recheckWorkshopNote: null }
    const row = { materialId: 'm', materialName: 'Túi', source: 'X', spec: null, otherPendingLenhCodes: [] } as unknown as ApprovalPreview['nonSteel']['rows'][number]
    expect(previewState({ ...base, nonSteel: { rows: [row], errors: [], allEnough: true } }).showEnough).toBe(false)
    expect(previewState({ ...base, nonSteel: { rows: [], errors: [], allEnough: false } }).showEnough).toBe(false)
  })

  it('AC-1.9: cache - mã lệnh khác nhau không dùng chung; đúng 60 s thì hết hạn; lỗi không bị cache', async () => {
    let t = 1000
    const cache = createTtlCache<string>(60_000, () => t)
    const load = vi.fn(async (): Promise<string> => 'ok')
    await cache.get('A', load)
    await cache.get('B', load)
    expect(load).toHaveBeenCalledTimes(2)
    t = 1000 + 60_000
    await cache.get('A', load)
    expect(load).toHaveBeenCalledTimes(3)

    const bad = vi.fn().mockRejectedValueOnce(new Error('lỗi mạng')).mockResolvedValueOnce('ok')
    await expect(cache.get('E', bad)).rejects.toThrow('lỗi mạng')
    await Promise.resolve()
    await expect(cache.get('E', bad)).resolves.toBe('ok')
    expect(bad).toHaveBeenCalledTimes(2)
  })
})
