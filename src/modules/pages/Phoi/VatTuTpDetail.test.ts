import { describe, expect, it } from 'vitest'
import type { BePieceStepProgress, BeProductionBatchPlan, BeProductionBatchPlanItem } from '../../../services/production-batches-api'
import { chotNumbers, createLatestGate, pickPieceNumbers, stepNumbers, type VatTuTpItem } from './VatTuTpDetail'

const cat = (o: Partial<BePieceStepProgress> = {}): BePieceStepProgress => ({
  step: 'CAT', requiredQty: 20, doneQty: 0, submittedQty: 0, passedQty: 0, failedQty: 0, ...o,
})

const planItem = (o: Partial<BeProductionBatchPlanItem> = {}): BeProductionBatchPlanItem => ({
  pieceId: '11', pieceCode: 'PAT', pieceName: 'PB mảnh pat', plannedQty: 20, awaitingQcQty: 0, passedQty: 0,
  openQty: 0, rawMaterialOnHand: 5, processSteps: ['CAT'], stepProgress: [cat()], qtyPerPiece: 2, ...o,
})

const plan = (items: BeProductionBatchPlanItem[]): BeProductionBatchPlan => ({
  poNumber: 'PO-1', salesOrderCode: 'SO-1', productName: 'Ghế', quantity: 10, items,
})

const parentItem = (o: Partial<VatTuTpItem> = {}): VatTuTpItem => ({
  orderId: '7', poNumber: 'SO-1', productName: 'Ghế', pieceId: '11', pieceCode: 'PAT', pieceName: 'PB mảnh pat',
  plannedQty: 20, awaitingQcQty: 0, passedQty: 0, rawMaterialOnHand: 5, processSteps: ['CAT'],
  stepProgress: [cat({ doneQty: 16, submittedQty: 16 })], qtyPerPiece: 2, ...o,
})

describe('createLatestGate', () => {
  it('nhận lần lượt các lượt về đúng thứ tự', () => {
    const gate = createLatestGate()
    const a = gate.begin()
    const b = gate.begin()
    expect(b).toBeGreaterThan(a)
    expect(gate.accept(a)).toBe(true)
    expect(gate.accept(b)).toBe(true)
  })

  it('lượt bắt đầu trước khi Lưu đợt xong mà về muộn thì bỏ, không đè số sau khi lưu', () => {
    const gate = createLatestGate()
    let shown = 16
    const apply = (ticket: number, value: number) => { if (gate.accept(ticket)) shown = value }
    const beforeSave = gate.begin() // vd lúc mở màn / realtime, chạy trước khi ghi xong
    const afterSave = gate.begin() // tải lại sau khi ghi xong
    apply(afterSave, 17)
    apply(beforeSave, 16)
    expect(shown).toBe(17)
  })

  it('lượt mới hơn về sau lượt cũ vẫn được ghi', () => {
    const gate = createLatestGate()
    const older = gate.begin()
    const newer = gate.begin()
    expect(gate.accept(older)).toBe(true)
    expect(gate.accept(newer)).toBe(true)
    expect(gate.accept(older)).toBe(false)
  })
})

describe('pickPieceNumbers', () => {
  it('lấy số của đúng mảnh trong kế hoạch của lệnh', () => {
    const p = plan([
      planItem({ pieceId: '10', pieceName: 'Mảnh khác', plannedQty: 4 }),
      planItem({ awaitingQcQty: 3, passedQty: 2, openQty: 1, rawMaterialOnHand: 9, stepProgress: [cat({ doneQty: 17, submittedQty: 16 })] }),
    ])
    expect(pickPieceNumbers(p, '11')).toEqual({
      plannedQty: 20, awaitingQcQty: 3, passedQty: 2, openQty: 1, rawMaterialOnHand: 9,
      stepProgress: [cat({ doneQty: 17, submittedQty: 16 })],
    })
  })

  it('lệnh không có trong kết quả hoặc mảnh không còn trong kế hoạch thì trả null (dùng lại số màn cha)', () => {
    expect(pickPieceNumbers(undefined, '11')).toBeNull()
    expect(pickPieceNumbers(plan([planItem({ pieceId: '10' })]), '11')).toBeNull()
  })

  it('BE không gửi openQty thì để trống, ChotPanel đọc từ danh sách lô', () => {
    const n = pickPieceNumbers(plan([planItem({ openQty: undefined })]), '11')
    expect(n?.openQty).toBeUndefined()
  })

  it('đè số mới lên mảnh màn cha nhưng giữ tên, mã lệnh, công đoạn', () => {
    const fresh = pickPieceNumbers(plan([planItem({ stepProgress: [cat({ doneQty: 17, submittedQty: 16 })] })]), '11')!
    const view: VatTuTpItem = { ...parentItem(), ...fresh }
    expect(view.poNumber).toBe('SO-1')
    expect(view.pieceName).toBe('PB mảnh pat')
    expect(view.processSteps).toEqual(['CAT'])
    expect(view.stepProgress[0].doneQty).toBe(17)
  })
})

describe('stepNumbers', () => {
  it('ca QA 16/11: Đã cắt 16 / Chưa gửi KCS 0, lưu 1 thành 17 / 1, lưu thêm 1 thành 18 / 2', () => {
    expect(stepNumbers(cat({ doneQty: 16, submittedQty: 16 }), 20)).toMatchObject({ done: 16, readyToSend: 0, remaining: 4 })
    expect(stepNumbers(cat({ doneQty: 17, submittedQty: 16 }), 20)).toMatchObject({ done: 17, readyToSend: 1, remaining: 3 })
    expect(stepNumbers(cat({ doneQty: 18, submittedQty: 16 }), 20)).toMatchObject({ done: 18, readyToSend: 2, remaining: 2 })
  })

  it('chưa có tiến độ công đoạn thì Cần = số kế hoạch, còn lại bằng 0', () => {
    expect(stepNumbers(null, 12)).toEqual({ required: 12, done: 0, passed: 0, failed: 0, remaining: 12, readyToSend: 0, awaitingQc: 0 })
  })

  it('Lỗi cộng vào Còn lại; Chờ KCS = đã gửi - đã duyệt; không ra số âm', () => {
    expect(stepNumbers(cat({ doneQty: 20, submittedQty: 20, passedQty: 15, failedQty: 2 }), 20))
      .toMatchObject({ remaining: 2, readyToSend: 0, awaitingQc: 5 })
    expect(stepNumbers(cat({ doneQty: 25, submittedQty: 25, passedQty: 25 }), 20)).toMatchObject({ remaining: 0, awaitingQc: 0 })
  })
})

describe('chotNumbers', () => {
  it('đã tự tải số thì lấy openQty cùng lần tải, bỏ số lô OPEN trong danh sách lô (có thể cũ)', () => {
    expect(chotNumbers({ plannedQty: 10, openQty: 3, awaitingQcQty: 2, passedQty: 1 }, 1, 0))
      .toEqual({ required: 10, openQty: 3, done: 6, remaining: 4 })
  })

  it('chưa tự tải được số thì dùng số lô OPEN trong danh sách lô', () => {
    expect(chotNumbers({ plannedQty: 10, awaitingQcQty: 2, passedQty: 1 }, 4, 0))
      .toEqual({ required: 10, openQty: 4, done: 7, remaining: 3 })
  })

  it('Gửi KCS xong: lô OPEN chuyển sang chờ KCS, Đã báo không tụt', () => {
    const before = chotNumbers({ plannedQty: 10, openQty: 3, awaitingQcQty: 0, passedQty: 5 }, 3, 0)
    const after = chotNumbers({ plannedQty: 10, openQty: 0, awaitingQcQty: 3, passedQty: 5 }, 3, 0)
    expect(after.done).toBe(before.done)
    expect(after.openQty).toBe(0)
  })

  it('Lỗi cộng vào Còn lại, không ra số âm', () => {
    expect(chotNumbers({ plannedQty: 10, openQty: 0, awaitingQcQty: 0, passedQty: 10 }, 0, 2).remaining).toBe(2)
    expect(chotNumbers({ plannedQty: 10, openQty: 4, awaitingQcQty: 0, passedQty: 10 }, 0, 0).remaining).toBe(0)
  })
})
