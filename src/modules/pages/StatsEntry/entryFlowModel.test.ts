import { describe, expect, it } from 'vitest'
import {
  isOrderWorkable, isPiWorkable, keepWorkshop, nextPisToTry, nextRecentCount, noWorkersText, NO_WORKERS_TEXT, openStep,
  orderStateLabel, pickDefaultOrder, piBlockedLabel, pisCoveredByRows, selectedWorkRowId, sliceRecent, sortOrders, sortPis,
  steelBlock, steelWaitingLine, STEEL_OLD_TEXT, summaryParts, visibleSteps, withSaveName, RECENT_FIRST,
  pausedPiSet, isPiPaused, pausedLast, workRowsToShow, entryBlockReason, withBlockReason,
} from './entryFlowModel'
import { EMPTY_SELECTION } from './statsEntryModel'

type Stage = 'ACTIVE' | 'PAUSED' | 'PENDING' | 'FINISHED'
const o = (id: string, floorStage: Stage, cutContinued?: boolean) => ({ productionOrderId: id, floorStage, cutContinued })

describe('sản phẩm: thứ tự và chọn mặc định', () => {
  const list = [o('a', 'PAUSED'), o('b', 'ACTIVE'), o('c', 'PENDING'), o('d', 'ACTIVE'), o('e', 'FINISHED', true), o('f', 'FINISHED')]

  it('làm được lên trước, tạm dừng / chưa cho làm xuống cuối, giữ thứ tự trong nhóm', () => {
    expect(sortOrders(list).map((x) => x.productionOrderId)).toEqual(['b', 'd', 'e', 'a', 'c', 'f'])
  })

  it('chọn sẵn sản phẩm làm được đầu tiên, không phải cái đầu danh sách', () => {
    expect(pickDefaultOrder(list, null)?.productionOrderId).toBe('b')
    expect(pickDefaultOrder([o('a', 'PAUSED'), o('c', 'PENDING')], null)?.productionOrderId).toBe('a')
    expect(pickDefaultOrder([], null)).toBeNull()
  })

  it('người dùng đã chọn thì giữ nguyên, kể cả sản phẩm tạm dừng', () => {
    expect(pickDefaultOrder(list, 'a')?.productionOrderId).toBe('a')
    expect(pickDefaultOrder(list, 'khong-co')?.productionOrderId).toBe('b')
  })

  it('chữ trạng thái: tạm dừng, chưa cho làm; làm được thì không có chữ', () => {
    expect(orderStateLabel(o('a', 'PAUSED'))).toBe('Tạm dừng')
    expect(orderStateLabel(o('c', 'PENDING'))).toBe('Chưa cho làm')
    expect(orderStateLabel(o('f', 'FINISHED'))).toBe('Chưa cho làm')
    expect(orderStateLabel(o('b', 'ACTIVE'))).toBeNull()
    expect(orderStateLabel(o('e', 'FINISHED', true))).toBeNull()
    expect(isOrderWorkable(o('e', 'FINISHED', true))).toBe(true)
  })
})

describe('khoá nút lưu khi sản phẩm không chạy', () => {
  it('mỗi trạng thái một câu lý do; đang chạy hoặc huỷ-cắt-tiếp thì không khoá', () => {
    expect(entryBlockReason(o('a', 'PAUSED'))).toBe('QLSX bấm Tiếp tục rồi mới nhập được')
    expect(entryBlockReason(o('c', 'PENDING'))).toBe('QLSX chưa bấm Bắt đầu')
    expect(entryBlockReason(o('f', 'FINISHED'))).toBe('SKU đã Kết thúc')
    expect(entryBlockReason(o('b', 'ACTIVE'))).toBeNull()
    expect(entryBlockReason(o('e', 'FINISHED', true))).toBeNull()
  })

  it('có lý do thì nút khoá kèm câu lý do; không có thì giữ nguyên nút', () => {
    const act = { label: 'Lưu 3 đoạn', disabled: false, reason: null as string | null }
    expect(withBlockReason(act, 'SKU đã Kết thúc')).toEqual({ label: 'Lưu 3 đoạn', disabled: true, reason: 'SKU đã Kết thúc' })
    expect(withBlockReason(act, null)).toBe(act)
  })
})

describe('lệnh: làm được hay không, xếp cuối', () => {
  it('lệnh làm được khi có ít nhất 1 sản phẩm làm được', () => {
    expect(isPiWorkable([o('a', 'PAUSED'), o('b', 'ACTIVE')])).toBe(true)
    expect(isPiWorkable([o('a', 'PAUSED')])).toBe(false)
    expect(isPiWorkable([])).toBe(false)
  })

  it('nhãn lệnh: toàn tạm dừng -> Tạm dừng; còn lại -> Chưa cho làm; làm được -> null', () => {
    expect(piBlockedLabel([o('a', 'PAUSED'), o('b', 'PAUSED')])).toBe('Tạm dừng')
    expect(piBlockedLabel([o('a', 'PAUSED'), o('b', 'PENDING')])).toBe('Chưa cho làm')
    expect(piBlockedLabel([])).toBe('Chưa cho làm')
    expect(piBlockedLabel([o('a', 'ACTIVE')])).toBeNull()
  })

  it('lệnh đã biết bị chặn xuống cuối, giữ thứ tự cũ', () => {
    const pis = [{ productionInvoiceId: '1' }, { productionInvoiceId: '2' }, { productionInvoiceId: '3' }]
    expect(sortPis(pis, { 1: 'Tạm dừng' }).map((p) => p.productionInvoiceId)).toEqual(['2', '3', '1'])
    expect(sortPis(pis, {}).map((p) => p.productionInvoiceId)).toEqual(['1', '2', '3'])
  })

  it('thử lệnh kế tiếp: bỏ lệnh đã thử, tối đa 4', () => {
    const pis = ['1', '2', '3', '4', '5', '6'].map((productionInvoiceId) => ({ productionInvoiceId }))
    expect(nextPisToTry(pis, ['1'])).toEqual(['2', '3', '4', '5'])
    expect(nextPisToTry(pis, ['1', '2', '3', '4', '5', '6'])).toEqual([])
  })
})

describe('câu loại sắt chưa nhận theo trạng thái BE', () => {
  const m = { materialName: 'Sắt V3' }

  it('kho chưa xuất: báo thủ kho xuất, không có nút Nhận ngay', () => {
    expect(steelBlock({ ...m, receiveState: 'NOT_ISSUED' })).toEqual({
      text: 'Kho chưa xuất sắt Sắt V3 cho lệnh này - báo thủ kho xuất', receiveIssueId: null,
    })
  })

  it('đã xuất chờ nhận: có nút Nhận ngay với lô đầu tiên', () => {
    const b = steelBlock({ ...m, receiveState: 'TO_RECEIVE', toReceiveIssueIds: ['9', '10'] })
    expect(b.receiveIssueId).toBe('9')
    expect(b.text).toMatch(/Kho đã xuất sắt Sắt V3/)
  })

  it('chờ nhận nhưng chưa có mã lô thì không có nút', () => {
    expect(steelBlock({ ...m, receiveState: 'TO_RECEIVE', toReceiveIssueIds: [] }).receiveIssueId).toBeNull()
  })

  it('đã nhận hoặc BE cũ (thiếu trường): giữ câu cũ', () => {
    expect(steelBlock({ ...m, receiveState: 'RECEIVED' })).toEqual({ text: STEEL_OLD_TEXT, receiveIssueId: null })
    expect(steelBlock(m)).toEqual({ text: STEEL_OLD_TEXT, receiveIssueId: null })
  })

  it('dòng trong hộp "N loại sắt chưa nhận"', () => {
    expect(steelWaitingLine({ ...m, receiveState: 'NOT_ISSUED' })).toBe('Sắt V3: kho chưa xuất')
    expect(steelWaitingLine({ ...m, receiveState: 'TO_RECEIVE' })).toBe('Sắt V3: chờ nhận')
    expect(steelWaitingLine(m)).toBe('Sắt V3')
  })
})

describe('chữ nút lưu', () => {
  it('bấm được thì ghi "Lưu cho <tên>"', () => {
    expect(withSaveName({ label: 'Lưu 20 đoạn', disabled: false }, ' Nguyễn Văn An ').label).toBe('Lưu cho Nguyễn Văn An')
  })

  it('đang khoá hoặc chưa có tên thì giữ chữ cũ', () => {
    expect(withSaveName({ label: 'Nhập số đoạn', disabled: true }, 'An').label).toBe('Nhập số đoạn')
    expect(withSaveName({ label: 'Lưu 5 đoạn', disabled: false }, '').label).toBe('Lưu 5 đoạn')
    expect(withSaveName({ label: 'Lưu 5 đoạn', disabled: false }, null).label).toBe('Lưu 5 đoạn')
  })
})

describe('Lần nhập gần đây: 5 dòng + Xem thêm', () => {
  const rows = Array.from({ length: 25 }, (_, i) => i)

  it('đầu tiên 5 dòng, còn lại để Xem thêm', () => {
    const r = sliceRecent(rows, RECENT_FIRST)
    expect(r.shown).toEqual([0, 1, 2, 3, 4])
    expect(r.hidden).toBe(20)
  })

  it('bấm Xem thêm mở thêm 20 dòng', () => {
    expect(nextRecentCount(RECENT_FIRST)).toBe(25)
    const r = sliceRecent(rows, nextRecentCount(RECENT_FIRST))
    expect(r.shown).toHaveLength(25)
    expect(r.hidden).toBe(0)
  })

  it('ít hơn 5 dòng thì không có gì ẩn', () => {
    expect(sliceRecent([1, 2], 5)).toEqual({ shown: [1, 2], hidden: 0 })
    expect(sliceRecent([], 5)).toEqual({ shown: [], hidden: 0 })
  })
})

describe('tóm tắt các bước đã chọn', () => {
  const full = {
    workshopName: 'Xưởng Phú An', stage: 'PHOI' as const, machineName: 'laser', workerName: 'Nguyễn Văn An',
    showStage: true, showMachine: true, showWorker: true,
  }

  it('đã chọn đủ: 4 phần theo thứ tự Xưởng, Tổ, Máy, Công nhân', () => {
    expect(summaryParts(full).map((p) => p.text)).toEqual(['Xưởng Phú An', 'Tổ Phôi', 'laser', 'Nguyễn Văn An'])
    expect(summaryParts(full).map((p) => p.field)).toEqual(['workshopId', 'stage', 'workstationId', 'workerId'])
  })

  it('bước chưa chọn không có phần', () => {
    expect(summaryParts({ ...full, machineName: null, workerName: null }).map((p) => p.text)).toEqual(['Xưởng Phú An', 'Tổ Phôi'])
    expect(summaryParts({ ...full, workshopName: null, stage: null, machineName: null, workerName: null })).toEqual([])
  })

  it('tab Nhập tay / Nhận sắt chỉ có xưởng', () => {
    expect(summaryParts({ ...full, showStage: false, showMachine: false, showWorker: false }).map((p) => p.text)).toEqual(['Xưởng Phú An'])
  })

  it('bước mở: bước đầu tiên chưa chọn; đã đủ thì gập hết; bấm Đổi thì mở bước đó', () => {
    const order = ['workshopId', 'stage', 'workstationId', 'workerId'] as const
    const none = { workshopId: false, stage: false, workstationId: false, workerId: false }
    expect(openStep(none, order, null)).toBe('workshopId')
    expect(openStep({ ...none, workshopId: true, stage: true }, order, null)).toBe('workstationId')
    const all = { workshopId: true, stage: true, workstationId: true, workerId: true }
    expect(openStep(all, order, null)).toBeNull()
    expect(openStep(all, order, 'stage')).toBe('stage')
    expect(openStep(all, ['workshopId'], 'workerId')).toBeNull()
  })

  it('chỉ hiện các bước tới bước chưa chọn đầu tiên', () => {
    const order = ['workshopId', 'stage', 'workstationId', 'workerId'] as const
    expect(visibleSteps({ workshopId: true, stage: false, workstationId: false, workerId: false }, order)).toEqual(['workshopId', 'stage'])
    expect(visibleSteps({ workshopId: true, stage: true, workstationId: true, workerId: true }, order)).toHaveLength(4)
  })

  it('xưởng đã lưu không còn trong danh sách thì bỏ cả các bước sau', () => {
    const sel = { ...EMPTY_SELECTION, workshopId: 'x', stage: 'HAN' as const, workstationId: 'm', workerId: 'w' }
    expect(keepWorkshop(sel, ['a', 'b'])).toEqual({ ...EMPTY_SELECTION, stage: 'HAN' })
    expect(keepWorkshop(sel, ['x'])).toBe(sel)
  })
})

describe('danh sách công nhân trống', () => {
  it('có công nhân chưa gắn xưởng: nói rõ số lượng và việc cần làm', () => {
    expect(noWorkersText('PHOI', 3)).toBe(
      'Có 3 công nhân tổ Phôi chưa gắn xưởng — báo QLSX gắn xưởng ở Sản lượng xưởng › Công nhân',
    )
  })

  it('không có / route lỗi / chưa biết tổ: câu cũ', () => {
    expect(noWorkersText('HAN', 0)).toBe(NO_WORKERS_TEXT)
    expect(noWorkersText('HAN', null)).toBe(NO_WORKERS_TEXT)
    expect(noWorkersText('HAN', undefined)).toBe(NO_WORKERS_TEXT)
    expect(noWorkersText(null, 5)).toBe(NO_WORKERS_TEXT)
  })
})

describe('Việc của máy: dòng đang mở', () => {
  const rows = [
    { id: '1', productionInvoiceId: 'A', materialId: 'm1', barsDoneEst: 10, barCount: 10 },
    { id: '2', productionInvoiceId: 'A', materialId: 'm2', barsDoneEst: 0, barCount: 8 },
    { id: '3', productionInvoiceId: 'B', materialId: 'm1', barsDoneEst: 2, barCount: 8 },
  ]

  it('chưa chọn lệnh: không dòng nào mở', () => {
    expect(selectedWorkRowId(rows, null, null)).toBeNull()
  })

  it('có loại sắt vừa bấm thì đúng dòng đó', () => {
    expect(selectedWorkRowId(rows, 'A', 'm1')).toBe('1')
    expect(selectedWorkRowId(rows, 'A', 'm2')).toBe('2')
  })

  it('không có loại sắt thì dòng chưa cắt xong đầu tiên của lệnh', () => {
    expect(selectedWorkRowId(rows, 'A', null)).toBe('2')
    expect(selectedWorkRowId(rows, 'B', 'khong-co')).toBe('3')
  })

  it('lệnh không có dòng nào trên máy: không mở dòng nào', () => {
    expect(selectedWorkRowId(rows, 'Z', null)).toBeNull()
  })

  it('bỏ ô chọn lệnh riêng khi mọi lệnh đã có dòng việc chưa xong', () => {
    const pis = [{ productionInvoiceId: 'A' }, { productionInvoiceId: 'B' }]
    expect(pisCoveredByRows(pis, new Set(['A', 'B']))).toBe(true)
    expect(pisCoveredByRows(pis, new Set(['A']))).toBe(false)
    expect(pisCoveredByRows([], new Set(['A']))).toBe(false)
  })
})

describe('lệnh tạm dừng (cùng luật băng "N lệnh đang tạm dừng")', () => {
  const r = (id: string, code: string, floorStage: string, status = 'IN_PROGRESS') => ({ productionInvoiceId: id, piCode: code, floorStage, status })

  it('chỉ lệnh còn hiệu lực, có SKU tạm dừng và không còn SKU đang chạy', () => {
    const p = pausedPiSet([
      r('1', 'PBG-1', 'PAUSED'), r('2', 'PBG-2', 'PAUSED'), r('2', 'PBG-2', 'PAUSED'),
      r('3', 'PBG-3', 'PAUSED'), r('3', 'PBG-3', 'ACTIVE'),
      r('4', 'PBG-4', 'PAUSED', 'COMPLETED'),
    ])
    expect([...p.ids].sort()).toEqual(['1', '2'])
    expect(isPiPaused(p, '1')).toBe(true)
    expect(isPiPaused(p, 'x', 'PBG-2')).toBe(true)
    expect(isPiPaused(p, '3', 'PBG-3')).toBe(false)
  })

  it('dòng / lệnh tạm dừng xuống cuối, giữ thứ tự trong nhóm', () => {
    const p = pausedPiSet([r('1', 'A', 'PAUSED')])
    const rows = [{ productionInvoiceId: '1', piCode: 'A' }, { productionInvoiceId: '2', piCode: 'B' }, { productionInvoiceId: '3', piCode: 'C' }]
    expect(pausedLast(rows, p).map((x) => x.productionInvoiceId)).toEqual(['2', '3', '1'])
  })

  it('khổ hẹp + đã chọn lệnh: chỉ dòng đang chọn; bấm xem thì đủ danh sách; máy tính giữ nguyên', () => {
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(workRowsToShow(rows, 'b', true, false)).toEqual({ rows: [{ id: 'b' }], collapsed: true })
    expect(workRowsToShow(rows, 'b', true, true).rows).toHaveLength(3)
    expect(workRowsToShow(rows, 'b', false, false).collapsed).toBe(false)
    expect(workRowsToShow(rows, null, true, false).rows).toHaveLength(3)
  })
})
