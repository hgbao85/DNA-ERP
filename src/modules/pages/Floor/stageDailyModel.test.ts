import { describe, expect, it } from 'vitest'
import type { BeStageDailyBoard, BeStageDailyRow, BeStageDetail } from '../../../services/floor-api'
import { phoiMaterialsOf, piecesOf } from './piDetailModel'
import { buildDailyBoard, dayLabel, pickStageRow, segmentKey, segmentName } from './stageDailyModel'

const seg = (cutLengthMm: number, s: { required: number; done: number; failed?: number }, id = String(cutLengthMm)) => ({
  segmentSpecId: id, cutLengthMm, failed: 0, openQty: 0, awaitingQcQty: 0, ...s, byOrder: [],
})

const plan = (items: { pieceId: string; plannedQty: number; passedQty: number; awaitingQcQty: number; failedQty?: number }[]) => ({
  poNumber: 'PO', salesOrderCode: null, productName: 'Ghế', quantity: 1,
  items: items.map((i) => ({ pieceCode: `M${i.pieceId}`, pieceName: `Mảnh ${i.pieceId}`, rawMaterialOnHand: null, processSteps: [], stepProgress: [], ...i })),
}) as unknown as BeStageDetail['plans'][string]

function detail(over: Partial<BeStageDetail>): BeStageDetail {
  return { productionInvoiceId: '45', piCode: 'PI-45', stage: 'PHOI', progress: {} as BeStageDetail['progress'], orders: [], phoi: [], plans: {}, ...over }
}

const beRow = (key: string, step: string, cells: [string, number, number][], over: Partial<BeStageDailyRow> = {}): BeStageDailyRow => ({
  key, step, materialId: null, materialCode: null, materialName: null, cutLengthMm: null, pieceId: null, pieceCode: null, pieceName: null,
  cells: cells.map(([day, morning, afternoon]) => ({ day, morning, afternoon })),
  total: cells.reduce((a, [, m, c]) => a + m + c, 0), ...over,
})
const board = (stage: 'PHOI' | 'HAN' | 'SON', days: string[], rows: BeStageDailyRow[]): BeStageDailyBoard => ({ productionInvoiceId: '45', stage, days, rows })

// Sắt A: Cắt 445 (2 dòng cùng cỡ, cùng khoá) + Cắt 590.5, rồi Uốn 445, Dập 445. Sắt B: chỉ Cắt 185. Công đoạn phụ nằm TRƯỚC Cắt trong dữ liệu mẫu để thử thứ tự.
const phoiDetail = detail({
  phoi: [
    {
      materialId: '1', materialCode: 'HOP', materialName: 'Sắt hộp', issuedBarCount: 0, steelBalance: null,
      segments: [seg(445, { required: 100, done: 40, failed: 5 }, 'a'), seg(445, { required: 20, done: 20 }, 'b'), seg(590.5, { required: 30, done: 0 })],
      steps: [
        { step: 'UON', segments: [seg(445, { required: 120, done: 60 })] },
        { step: 'DAP', segments: [seg(445, { required: 120, done: 0 })] },
      ],
    },
    {
      materialId: '2', materialCode: 'PHI4', materialName: 'Sắt phi 4', issuedBarCount: 0, steelBalance: null,
      segments: [seg(185, { required: 50, done: 50 })], steps: [],
    },
  ],
  plans: { '9': plan([{ pieceId: '7', plannedQty: 40, passedQty: 10, awaitingQcQty: 5, failedQty: 0 }]) },
}) as BeStageDetail

const materials = phoiMaterialsOf(phoiDetail, null)
const pieces = piecesOf(phoiDetail, null)

describe('stageDailyModel', () => {
  it('khoá đoạn khớp BE, chiều dài lẻ giữ phần thập phân; tên dùng số kiểu vi-VN', () => {
    expect(segmentKey('1', 'CAT', 445)).toBe('s:1:CAT:445')
    expect(segmentKey('1', 'CAT', 590.5)).toBe('s:1:CAT:590.5')
    expect(segmentName('Sắt hộp', 590.5)).toBe('Sắt hộp · 590,5 mm')
    expect(dayLabel('2026-12-02')).toBe('02/12')
  })

  it('Phôi: nhóm theo thứ tự Cắt, Uốn, Dập rồi Mảnh Phôi', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', [], []), materials, pieces)
    expect(b.groups.map((g) => g.title)).toEqual(['Cắt', 'Uốn', 'Dập', 'Mảnh Phôi'])
  })

  it('ghép số ngày vào đúng dòng đoạn, kể cả chiều dài lẻ 590.5', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01', '2026-12-02'], [
      beRow('s:1:CAT:445', 'CAT', [['2026-12-01', 10, 5], ['2026-12-02', 0, 8]]),
      beRow('s:1:CAT:590.5', 'CAT', [['2026-12-02', 3, 0]]),
      beRow('s:1:UON:445', 'UON', [['2026-12-01', 0, 7]]),
    ]), materials, pieces)
    const cat = b.groups[0]
    const r445 = cat.rows.find((r) => r.key === 's:1:CAT:445')!
    expect(r445.cells).toEqual([{ morning: 10, afternoon: 5 }, { morning: 0, afternoon: 8 }])
    expect(r445.total).toBe(23)
    const r590 = cat.rows.find((r) => r.key === 's:1:CAT:590.5')!
    expect(r590.name).toBe('Sắt hộp · 590,5 mm')
    expect(r590.total).toBe(3)
    expect(r590.outOfPlan).toBe(false)
    expect(b.groups[1].rows[0].total).toBe(7)
  })

  it('2 cỡ trùng khoá được cộng dồn thành 1 dòng; Cần, Còn thiếu, % lấy từ chi tiết', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', [], []), materials, pieces)
    const r = b.groups[0].rows.find((x) => x.key === 's:1:CAT:445')!
    // Dòng a: cần 100, đã làm 40, lỗi 5 -> được tính 35, thiếu 65. Dòng b: cần 20, đủ 20. Cộng: cần 120, tính 55, thiếu 65.
    expect(r.required).toBe(120)
    expect(r.remaining).toBe(65)
    expect(r.counted).toBe(55)
    expect(r.percent).toBe(45)
    expect(b.groups[0].rows.filter((x) => x.key === 's:1:CAT:445')).toHaveLength(1)
  })

  it('dòng có Cần mà chưa báo vẫn hiện, ô trống', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01'], [beRow('s:1:CAT:445', 'CAT', [['2026-12-01', 4, 0]])]), materials, pieces)
    const r = b.groups[0].rows.find((x) => x.key === 's:2:CAT:185')!
    expect(r.required).toBe(50)
    expect(r.total).toBe(0)
    expect(r.cells).toEqual([{ morning: 0, afternoon: 0 }])
    expect(r.remaining).toBe(0)
    expect(r.percent).toBe(100)
  })

  it('dòng báo ngoài định mức vẫn hiện, Cần = null, không vào Còn thiếu / %', () => {
    const extra = beRow('s:9:CAT:300', 'CAT', [['2026-12-01', 6, 0]], { materialId: '9', materialName: 'Sắt lạ', materialCode: 'LA', cutLengthMm: 300 })
    const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01'], [extra]), materials, pieces)
    const cat = b.groups[0]
    const r = cat.rows[cat.rows.length - 1]
    expect(r.outOfPlan).toBe(true)
    expect(r.name).toBe('Sắt lạ · 300 mm')
    expect(r.required).toBeNull()
    expect(r.remaining).toBeNull()
    expect(r.percent).toBeNull()
    expect(r.total).toBe(6)
    // Tổng báo của nhóm tính cả dòng ngoài định mức; Cần chỉ cộng dòng có định mức.
    expect(cat.totals.total).toBe(6)
    expect(cat.totals.required).toBe(100 + 20 + 30 + 50)
  })

  it('dòng TỔNG nhóm: Σ Cần, Σ từng ô, Σ Tổng báo, Σ Còn thiếu, % theo số được tính', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01', '2026-12-02'], [
      beRow('s:1:CAT:445', 'CAT', [['2026-12-01', 10, 5]]),
      beRow('s:2:CAT:185', 'CAT', [['2026-12-01', 1, 1], ['2026-12-02', 0, 9]]),
    ]), materials, pieces)
    const t = b.groups[0].totals
    expect(t.name).toBe('TỔNG')
    expect(t.required).toBe(200) // 120 + 30 + 50
    expect(t.cells).toEqual([{ morning: 11, afternoon: 6 }, { morning: 0, afternoon: 9 }])
    expect(t.total).toBe(26)
    // Còn thiếu: dòng 445 = 65, dòng 590.5 = 30, dòng 185 = 0.
    expect(t.remaining).toBe(95)
    // Đã tính: 55 + 0 + 50 = 105 / 200.
    expect(t.percent).toBe(52)
  })

  it('Mảnh Phôi: mảnh ghép theo khoá p<pieceId>, Còn thiếu và % từ chi tiết', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01'], [beRow('p7', 'PIECE', [['2026-12-01', 4, 3]])]), materials, pieces)
    const g = b.groups[b.groups.length - 1]
    expect(g.title).toBe('Mảnh Phôi')
    expect(g.rows[0].key).toBe('p7')
    expect(g.rows[0].name).toBe('Mảnh 7')
    expect(g.rows[0].total).toBe(7)
    expect(g.rows[0].required).toBe(40)
    expect(g.rows[0].remaining).toBe(25) // đạt 10 + KCS đang chấm 5 = 15 được tính
    expect(g.rows[0].percent).toBe(37)
  })

  it('Hàn / Sơn: đúng 1 nhóm "Mảnh"', () => {
    for (const st of ['HAN', 'SON'] as const) {
      const d = detail({ stage: st, phoi: null, plans: { '9': plan([{ pieceId: '7', plannedQty: 40, passedQty: 10, awaitingQcQty: 0 }, { pieceId: '8', plannedQty: 20, passedQty: 20, awaitingQcQty: 0 }]) } })
      const b = buildDailyBoard(st, board(st, ['2026-12-01'], [beRow('p8', 'PIECE', [['2026-12-01', 2, 2]])]), phoiMaterialsOf(d, null), piecesOf(d, null))
      expect(b.groups).toHaveLength(1)
      expect(b.groups[0].title).toBe('Mảnh')
      expect(b.groups[0].rows.map((r) => r.key)).toEqual(['p7', 'p8'])
      expect(b.groups[0].totals.required).toBe(60)
      expect(b.groups[0].totals.remaining).toBe(30)
    }
  })

  it('lệnh chưa có lần báo nào: vẫn hiện bảng Cần, hasReports = false', () => {
    const b = buildDailyBoard('PHOI', board('PHOI', [], []), materials, pieces)
    expect(b.hasReports).toBe(false)
    expect(b.days).toEqual([])
    expect(b.groups[0].rows.length).toBeGreaterThan(0)
  })

  it('chưa có dữ liệu ngày (null) vẫn dựng được bảng Cần', () => {
    const b = buildDailyBoard('PHOI', null, materials, pieces)
    expect(b.hasReports).toBe(false)
    expect(b.groups[0].totals.required).toBeGreaterThan(0)
  })
})

describe('stageDailyModel - mảnh Phôi có công đoạn', () => {
  const sp = (step: string, requiredQty: number, doneQty: number, failedQty = 0, shortQty?: number) => ({ step, requiredQty, doneQty, submittedQty: 0, passedQty: 0, failedQty, shortQty })
  const withSteps = (id: string, steps: ReturnType<typeof sp>[], processSteps: string[]) => ({
    pieceId: id, plannedQty: 40, passedQty: 0, awaitingQcQty: 0, pieceCode: `M${id}`, pieceName: `Mảnh ${id}`, rawMaterialOnHand: null, processSteps, stepProgress: steps,
  })
  const mkPlan = (items: unknown[]) => ({ poNumber: 'PO', salesOrderCode: null, productName: 'Ghế', quantity: 1, items }) as unknown as BeStageDetail['plans'][string]
  const d = detail({
    phoi: phoiDetail.phoi,
    plans: { '9': mkPlan([withSteps('5', [sp('CAT', 40, 30, 4, 2), sp('DAP', 40, 50)], ['CAT', 'DAP']), withSteps('7', [], [])]) },
  })
  const b = buildDailyBoard('PHOI', board('PHOI', ['2026-12-01'], [
    beRow('p5:CAT', 'CAT', [['2026-12-01', 6, 0]]),
    beRow('p5:DAP', 'DAP', [['2026-12-01', 0, 9]]),
  ]), phoiMaterialsOf(d, null), piecesOf(d, null), d.plans)

  it('mảnh có công đoạn nằm ở nhóm công đoạn, sau dòng đoạn sắt; số từ stepProgress', () => {
    const cat = b.groups.find((g) => g.id === 'step:CAT')!
    expect(b.groups[0].id).toBe('step:CAT')
    const keys = cat.rows.map((r) => r.key)
    expect(keys.indexOf('p5:CAT')).toBeGreaterThan(keys.indexOf('s:2:CAT:185'))
    const r = cat.rows.find((x) => x.key === 'p5:CAT')!
    expect(r.name).toBe('Mảnh 5')
    expect(r.sub).toBe('M5')
    expect(r.required).toBe(40)
    expect(r.counted).toBe(24) // 30 - 4 - 2
    expect(r.remaining).toBe(16)
    expect(r.percent).toBe(60)
    expect(r.total).toBe(6)
  })

  it('đã tính chặn trần ở Cần; nhóm DAP được tạo khi chưa có', () => {
    const dap = b.groups.find((g) => g.id === 'step:DAP')!
    const r = dap.rows.find((x) => x.key === 'p5:DAP')!
    expect(r.counted).toBe(40)
    expect(r.remaining).toBe(0)
    expect(r.total).toBe(9)
  })

  it('mảnh có công đoạn không còn ở "Mảnh Phôi"; mảnh không công đoạn vẫn ở đó', () => {
    const piece = b.groups.find((g) => g.id === 'piece')!
    expect(piece.rows.map((r) => r.key)).toEqual(['p7'])
  })

  it('cùng mảnh ở 2 SKU thì cộng dồn', () => {
    const d2 = detail({ phoi: [], plans: { '9': mkPlan([withSteps('5', [sp('CAT', 10, 10)], ['CAT'])]), '10': mkPlan([withSteps('5', [sp('CAT', 20, 5)], ['CAT'])]) } })
    const b2 = buildDailyBoard('PHOI', null, [], piecesOf(d2, null), d2.plans)
    const r = b2.groups[0].rows[0]
    expect(r.required).toBe(30)
    expect(r.counted).toBe(15)
    expect(r.remaining).toBe(15)
  })
})

describe('pickStageRow', () => {
  const r = (productionInvoiceId: string, complete: boolean) => ({ productionInvoiceId, complete })

  it('pickedPi khớp thì trả dòng đó, kể cả dòng đã xong', () => {
    const rows = [r('1', true), r('2', false)]
    expect(pickStageRow(rows, '1')).toBe(rows[0])
  })

  it('R5: dòng đầu xong 100%, dòng 2 chưa xong, pickedPi null thì chọn dòng 2', () => {
    const rows = [r('1', true), r('2', false), r('3', false)]
    expect(pickStageRow(rows, null)).toBe(rows[1])
    expect(pickStageRow(rows, undefined)).toBe(rows[1])
  })

  it('pickedPi không còn trong danh sách thì rơi về dòng chưa xong đầu tiên', () => {
    const rows = [r('1', true), r('2', false)]
    expect(pickStageRow(rows, '999')).toBe(rows[1])
  })

  it('mọi dòng đã xong thì trả rows[0]', () => {
    const rows = [r('1', true), r('2', true)]
    expect(pickStageRow(rows, null)).toBe(rows[0])
  })

  it('mảng rỗng thì null', () => {
    expect(pickStageRow([], null)).toBeNull()
    expect(pickStageRow([], '1')).toBeNull()
  })
})
