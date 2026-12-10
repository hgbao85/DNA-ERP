import { describe, expect, it } from 'vitest'
import type { CuttingBatchFixMaterial, CuttingDefaults } from '../../../services/cutting-batch-api'
import {
  bestFixKey, buildBarStatus, buildPartialQuantities, buildBarSummary, buildMachineParams, buildRuleReason, collectMaterialsInTable, cutModesHelp, fmtBarMm,
  isBadStockLength, materialLabel, mergeSkuCount, needDatesText, overThresholdText, pctColor, roundUp5cm, selectedFirst, splitFixMaterials,
  resultsTabBadge, solveHeaderState, stdLabelFor, summarizeCodes, workshopText,
} from './gomDotCatUi'

describe('mergeSkuCount (09/12/2026)', () => {
  it('các phần cùng dòng đơn tính 1 SKU, dòng không có mã dòng đơn tính riêng', () => {
    expect(mergeSkuCount([{ salesOrderItemId: '5' }, { salesOrderItemId: '5' }, { salesOrderItemId: '6' }])).toBe(2)
    expect(mergeSkuCount([{ salesOrderItemId: null }, {}, { salesOrderItemId: '5' }])).toBe(3)
    expect(mergeSkuCount([])).toBe(0)
  })
  it('10/12/2026: cùng mẫu khác màu tính 1, kể cả khác dòng đơn / khác đơn', () => {
    expect(mergeSkuCount([
      { mfgProductId: '9', salesOrderItemId: '1' }, { mfgProductId: '9', salesOrderItemId: '2' },
      { mfgProductId: '9', salesOrderItemId: '3' }, { mfgProductId: '10', salesOrderItemId: '4' },
    ])).toBe(2)
  })
})

describe('fmtBarMm', () => {
  it('làm tròn mm trước rồi ghi dạng "6.000 mm"', () => {
    expect(fmtBarMm(6000)).toBe('6.000 mm')
    expect(fmtBarMm(5849.6)).toBe('5.850 mm')
    expect(fmtBarMm(600)).toBe('600 mm')
  })
})

describe('summarizeCodes', () => {
  it('tối đa 3 mã, quá thì +N, title đủ', () => {
    expect(summarizeCodes(['A', 'B'])).toEqual({ text: 'A, B', full: 'A, B' })
    expect(summarizeCodes(['A', 'B', 'C', 'D', 'E'])).toEqual({ text: 'A, B, C +2', full: 'A, B, C, D, E' })
  })
  it('bỏ mã trùng và rỗng', () => {
    expect(summarizeCodes(['A', 'A', '', 'B']).text).toBe('A, B')
    expect(summarizeCodes([]).text).toBe('')
  })
})

describe('selectedFirst', () => {
  it('dòng chọn lên đầu, mỗi nhóm giữ thứ tự cũ', () => {
    const items = [1, 2, 3, 4, 5, 6]
    expect(selectedFirst(items, (n) => n === 5 || n === 2)).toEqual([2, 5, 1, 3, 4, 6])
  })
  it('không chọn gì thì giữ nguyên', () => {
    expect(selectedFirst([3, 1, 2], () => false)).toEqual([3, 1, 2])
  })
})

describe('workshopText', () => {
  it('không lặp chữ Xưởng', () => {
    expect(workshopText('Xưởng Phước An')).toBe('Xưởng Phước An')
    expect(workshopText('Phước An')).toBe('Xưởng Phước An')
  })
})

describe('buildBarSummary', () => {
  it('gọn một dòng', () => {
    expect(buildBarSummary({ count: 2, workshopName: 'Xưởng Phước An', machineLabel: 'MC Tự động', cutMode: 'AUTO' }))
      .toBe('2 SKU · Xưởng Phước An · MC Tự động · Bình thường')
  })
  it('chưa chọn xưởng thì bỏ phần xưởng; chế độ đơn gấp', () => {
    expect(buildBarSummary({ count: 1, workshopName: null, machineLabel: 'MC Laser', cutMode: 'ACCEPT_OVER' }))
      .toBe('1 SKU · MC Laser · Hao hụt cao hơn')
  })
})

describe('buildBarStatus', () => {
  const base = { workshopChosen: true, reasonMissing: false, ruleBlocked: false, overCount: 0, hasMatchingResult: false, hasOtherResult: false }
  it('thiếu xưởng là đỏ và ưu tiên cao nhất', () => {
    expect(buildBarStatus({ ...base, workshopChosen: false, ruleBlocked: true })).toMatchObject({ tone: 'red', text: 'Chọn xưởng trước khi tính', fixLink: false })
  })
  it('vượt luật gộp đỏ kèm nút xem cách xử lý', () => {
    expect(buildBarStatus({ ...base, ruleBlocked: true })).toMatchObject({ tone: 'red', fixLink: true })
  })
  it('ước tính vượt ngưỡng là vàng cam', () => {
    expect(buildBarStatus({ ...base, overCount: 2 })).toMatchObject({ tone: 'amber', fixLink: true })
  })
  it('không cảnh báo thì nói tình trạng kết quả', () => {
    expect(buildBarStatus(base).text).toBe('Chưa tính')
    expect(buildBarStatus({ ...base, hasMatchingResult: true }).text).toContain('Đã có kết quả')
    expect(buildBarStatus({ ...base, hasOtherResult: true }).text).toContain('máy/chế độ khác')
  })
})

describe('pctColor', () => {
  it('số bộ giải đã kiểm: vượt ngưỡng đỏ, đạt xanh', () => {
    expect(pctColor('checked', false)).toBe('var(--fg-b91c1c)')
    expect(pctColor('checked', true)).toBe('var(--fg-166534)')
  })
  it('số ước tính luôn vàng cam', () => {
    expect(pctColor('estimate', false)).toBe('var(--fg-b45309)')
    expect(pctColor('estimate', true)).toBe('var(--fg-b45309)')
  })
})

describe('overThresholdText', () => {
  it('nói rõ % là tổng thấp nhất của cả đợt', () => {
    expect(overThresholdText('1%', '16,75%')).toBe('có cây vượt 1%; chấp nhận các cây đó thì cả đợt hao thấp nhất 16,75%')
  })
})

describe('roundUp5cm / materialLabel / isBadStockLength', () => {
  it('làm tròn lên bội 50 mm', () => {
    expect(roundUp5cm(5830)).toBe(5850)
    expect(roundUp5cm(5850)).toBe(5850)
    expect(roundUp5cm(6000)).toBe(6000)
  })
  it('nhãn "Tên · Quy cách", thiếu tên thì rơi về mã', () => {
    expect(materialLabel('Sắt hộp', 'H13-26', 'SAT-1')).toBe('Sắt hộp · H13-26')
    expect(materialLabel(' ', null, 'SAT-1')).toBe('SAT-1')
  })
  it('ô chiều dài: rỗng không sai, ngoài khoảng 500-20000 hoặc không phải số thì sai', () => {
    expect(isBadStockLength('')).toBe(false)
    expect(isBadStockLength('5850')).toBe(false)
    expect(isBadStockLength('6')).toBe(true)
    expect(isBadStockLength('20001')).toBe(true)
    expect(isBadStockLength('abc')).toBe(true)
  })
})

describe('collectMaterialsInTable / stdLabelFor / needDatesText', () => {
  it('mỗi quy cách một dòng, sắp theo tên rồi quy cách', () => {
    const mat = (materialId: string, materialCode: string, materialName: string, materialSpec: string | null) =>
      ({ materialId, materialCode, materialName, materialSpec, stockLengthMm: null })
    const out = collectMaterialsInTable([
      { materials: [mat('2', 'B', 'Sắt vuông', 'V20'), mat('1', 'A', 'Sắt vuông', 'V15')] },
      { materials: [mat('1', 'A', 'Sắt vuông', 'V15')] },
    ])
    expect(out.map((m) => m.label)).toEqual(['Sắt vuông · V15', 'Sắt vuông · V20'])
  })
  it('nhãn cây chuẩn hay cây đã đổi', () => {
    expect(stdLabelFor(null, 6000)).toBe('cây chuẩn 6.000 mm')
    expect(stdLabelFor(6000, 6000)).toBe('cây chuẩn 6.000 mm')
    expect(stdLabelFor(5850, 6000)).toBe('cây 5.850 mm')
  })
  it('mốc cần sắt: không có, một ngày, một khoảng', () => {
    expect(needDatesText([])).toBe('· chưa có mốc cần sắt')
    expect(needDatesText(['2026-11-12T10:00:00'])).toBe('· mốc cần sắt 12/11')
    expect(needDatesText(['2026-11-12T01:00:00', '2026-11-12T20:00:00'])).toBe('· mốc cần sắt 12/11')
    expect(needDatesText(['2026-11-12T10:00:00', '2026-11-15T10:00:00'])).toBe('· mốc cần sắt 12/11 → 15/11')
  })
})

describe('buildRuleReason', () => {
  const base = { beReason: null, selectedCount: 2, mergeMax: 2, mergeWindow: 5, span: null }
  it('ưu tiên câu của BE', () => {
    expect(buildRuleReason({ ...base, beReason: 'BE nói không' })).toBe('BE nói không')
  })
  it('quá số SKU tối đa', () => {
    expect(buildRuleReason({ ...base, selectedCount: 3 })).toBe('Đợt gồm 3 SKU, tối đa 2 SKU mỗi đợt/lệnh gộp.')
  })
  // 24/11/2026 (nghiệp vụ): bỏ chặn khung N ngày - mốc cách xa vẫn gộp được.
  it('mốc cách nhau xa (20 ngày) không còn bị chặn', () => {
    const span = (days: number) => ({
      days, earliest: { code: 'A', date: '2026-11-10' }, latest: { code: 'B', date: '2026-11-30' },
    })
    expect(buildRuleReason({ ...base, span: span(4) })).toBeNull()
    expect(buildRuleReason({ ...base, span: span(20) })).toBeNull()
  })
})

describe('bestFixKey / splitFixMaterials', () => {
  const mat = (p: Partial<CuttingBatchFixMaterial>): CuttingBatchFixMaterial => ({
    materialId: 'm', materialCode: 'M', thresholdPct: 1, stockLengthMm: null, status: 'over', wastePct: 3, bars: null,
    verifiedLengthSource: 'fixed', itemIds: [], addSuggestion: null, addReason: null, customLength: null, urgent: null, ...p,
  })
  const res = (wastePct: number) => ({ wastePct }) as never
  it('chọn cách đạt ngưỡng có hao hụt thấp nhất', () => {
    expect(bestFixKey(mat({}), false)).toBeNull()
    expect(bestFixKey(mat({ customLength: res(0.8), urgent: res(0.5) }), false)).toBe('urgent')
    expect(bestFixKey(mat({ customLength: res(0.4), urgent: res(0.5) }), false)).toBe('custom')
    expect(bestFixKey(mat({ addSuggestion: { meetsThreshold: true, wastePct: 0.2 } as never, urgent: res(0.5) }), false)).toBe('add')
  })
  it('xưởng có luật số cỡ thì không so cách đặt riêng', () => {
    expect(bestFixKey(mat({ customLength: res(0.4), urgent: res(0.9) }), true)).toBe('urgent')
  })
  it('cách vượt ngưỡng không được chọn', () => {
    expect(bestFixKey(mat({ urgent: res(2) }), false)).toBeNull()
  })
  it('chia theo trạng thái; chưa có gợi ý thì rỗng', () => {
    const fix = { materials: [mat({ status: 'over' }), mat({ status: 'ok' }), mat({ status: 'unknown' })] } as never
    const g = splitFixMaterials(fix)
    expect([g.over.length, g.ok.length, g.unknown.length]).toEqual([1, 1, 1])
    expect(splitFixMaterials(null).over).toEqual([])
  })
})

describe('buildMachineParams / cutModesHelp', () => {
  const d = {
    solverBundleFactors: [14, 16], solverMctdBladeWidthMm: 5, solverMctdTrimStartMm: 20, solverMaxManualCuts: 3,
    solverMaxSizesPerPattern: 4, solverBladeWidthMm: 2, solverTrimStartMm: 10, solverLaserMinTailMm: 100,
    solverStockLengths: [6000], solverMaxSurplus: 1, solverMergeWindowDays: 5,
    solverMaxSizesPerBarByWorkshop: { PA: 2 }, solverBundleFactorsBySpec: {},
  } as unknown as CuttingDefaults
  const labels = (p: { label: string }[] | null) => (p ?? []).map((x) => x.label)
  it('BE cũ chưa trả thông số thì không hiện', () => {
    expect(buildMachineParams(null, 'laser', () => undefined)).toBeNull()
    expect(buildMachineParams({} as CuttingDefaults, 'laser', () => undefined)).toBeNull()
  })
  it('MC Laser có đoạn cuối tối thiểu, không có số cây/bó', () => {
    const l = labels(buildMachineParams(d, 'laser', () => undefined))
    expect(l).toContain('Đoạn cuối tối thiểu')
    expect(l).not.toContain('Số cây mỗi bó')
  })
  it('MC Tự động có số cây mỗi bó khi bảng quy cách rỗng, theo bảng khi có dòng', () => {
    expect(labels(buildMachineParams(d, 'tu_dong', () => undefined))).toContain('Số cây mỗi bó')
    const withSpecs = { ...d, solverBundleFactorsBySpec: { V15: [14, 16] } } as unknown as CuttingDefaults
    const l = labels(buildMachineParams(withSpecs, 'tu_dong', () => undefined))
    expect(l).toContain('Số cây/bó')
    expect(l).toContain('Cắt lẻ (phần không đủ bó)')
  })
  it('luật theo xưởng ghi tên xưởng, thiếu tên thì dùng mã', () => {
    const p = buildMachineParams(d, 'laser', (c) => (c === 'PA' ? 'Phước An' : undefined))
    expect(p?.find((x) => x.label.startsWith('Cỡ đoạn tối đa/cây'))?.value).toBe('Phước An: 2')
    const q = buildMachineParams(d, 'laser', () => undefined)
    expect(q?.find((x) => x.label.startsWith('Cỡ đoạn tối đa/cây'))?.value).toBe('PA: 2')
  })
  it('giải thích chế độ cắt bỏ phần ngoặc ở nhãn', () => {
    const t = cutModesHelp(' | ')
    expect(t.startsWith('Bình thường: ')).toBe(true)
    expect(t).toContain(' | Chấp nhận hao hụt cao hơn: ')
  })
})

describe('solveHeaderState (30/11/2026)', () => {
  it('CALCULATING có queuePosition số -> QUEUED (chờ, chưa chạy)', () => {
    expect(solveHeaderState({ displayStatus: 'CALCULATING', queuePosition: 2 })).toEqual({ kind: 'QUEUED', position: 2 })
  })
  it('CALCULATING queuePosition null/thiếu -> RUNNING', () => {
    expect(solveHeaderState({ displayStatus: 'CALCULATING', queuePosition: null })).toEqual({ kind: 'RUNNING' })
    expect(solveHeaderState({ displayStatus: 'CALCULATING' })).toEqual({ kind: 'RUNNING' })
  })
  it('CANCELLED -> CANCELLED (không phải NEEDS_ACTION)', () => {
    expect(solveHeaderState({ displayStatus: 'CANCELLED', queuePosition: null })).toEqual({ kind: 'CANCELLED' })
    expect(solveHeaderState({ displayStatus: 'NEEDS_ACTION' })).toEqual({ kind: 'NEEDS_ACTION' })
    expect(solveHeaderState({ displayStatus: 'OK' })).toEqual({ kind: 'DONE' })
  })
})

describe('resultsTabBadge (30/11/2026)', () => {
  const ready = { displayStatus: 'OK' as const, invoiceReadiness: { ready: true, reason: null } }
  const calc = { displayStatus: 'CALCULATING' as const, invoiceReadiness: null }
  const failed = { displayStatus: 'NEEDS_ACTION' as const, invoiceReadiness: null }
  const cancelled = { displayStatus: 'CANCELLED' as const, invoiceReadiness: null }
  it('1 xong + 3 đang tính -> không còn "4 · xong"', () => {
    expect(resultsTabBadge([ready, calc, calc, calc])).toEqual({ text: '1 xong · 3 đang tính', hasReady: true })
  })
  it('còn thẻ khác (lỗi/huỷ) thì ghi tổng ở đầu', () => {
    expect(resultsTabBadge([ready, failed, cancelled])).toEqual({ text: '3 · 1 xong', hasReady: true })
    expect(resultsTabBadge([ready, calc, cancelled])).toEqual({ text: '3 · 1 xong · 1 đang tính', hasReady: true })
  })
  it('chỉ đang tính / chỉ xong / không có gì đặc biệt', () => {
    expect(resultsTabBadge([calc, calc])).toEqual({ text: '2 đang tính', hasReady: false })
    expect(resultsTabBadge([ready, ready])).toEqual({ text: '2 xong', hasReady: true })
    expect(resultsTabBadge([failed, cancelled])).toEqual({ text: '2', hasReady: false })
  })
})

describe('buildPartialQuantities (Tính cắt nháp: tính ít hơn số bộ)', () => {
  const sel = [
    { productionInvoiceItemId: '1', mfgProductCode: 'GHE-A', quantity: 10 },
    { productionInvoiceItemId: '2', mfgProductCode: 'BAN-B', quantity: 4 },
  ]
  it('trống hoặc bằng đủ số bộ thì không gửi; ít hơn thì gửi', () => {
    expect(buildPartialQuantities(sel, {})).toEqual({ quantities: [], error: null })
    expect(buildPartialQuantities(sel, { '1': ' 6 ', '2': '4' })).toEqual({
      quantities: [{ productionInvoiceItemId: '1', quantity: 6 }],
      error: null,
    })
  })
  it('số lẻ, số 0 hoặc vượt số bộ thì báo lỗi theo mã SKU', () => {
    expect(buildPartialQuantities(sel, { '1': '2.5' }).error).toBe('GHE-A: số bộ tính phải là số nguyên từ 1')
    expect(buildPartialQuantities(sel, { '2': '0' }).error).toBe('BAN-B: số bộ tính phải là số nguyên từ 1')
    expect(buildPartialQuantities(sel, { '2': '5' }).error).toBe('BAN-B: chỉ còn 4 bộ, không tính 5 bộ được')
  })
})
