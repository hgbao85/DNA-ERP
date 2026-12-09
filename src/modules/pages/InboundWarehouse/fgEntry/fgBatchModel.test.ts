import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../../services/core/apiError'
import {
  batchablePieces, batchBlockReason, batchSaveLabel, buildBatchPlan, clearSavedInputs, fgSaveLabel, isUnknownOutcome,
  parseBatchQty, pieceRemaining, resolveUnknown, runBatch, summarizeBatch, BATCH_EMPTY_TEXT, BATCH_ERROR_TEXT, UNKNOWN_SAVED_TEXT,
} from './fgBatchModel'

const piece = (id: string, total: number, ready: number, checked: number) => ({
  pieceId: id, pieceName: `Mảnh ${id}`, totalQty: total, readyQty: ready, checkedQty: checked,
})

describe('lọc mảnh nhập được', () => {
  it('còn lại = min(tổng, hiện có) - đã kiểm; chỉ giữ mảnh còn lại > 0', () => {
    expect(pieceRemaining(piece('a', 10, 6, 2))).toBe(4)
    expect(pieceRemaining(piece('a', 5, 9, 1))).toBe(4)
    const rows = batchablePieces([piece('a', 10, 6, 2), piece('b', 10, 0, 0), piece('c', 4, 4, 4), piece('d', 3, 3, 0)])
    expect(rows.map((r) => [r.pieceId, r.remaining])).toEqual([['a', 4], ['d', 3]])
  })
  it('không có dữ liệu thì rỗng', () => {
    expect(batchablePieces(null)).toEqual([])
  })
})

describe('kiểm số ≤ còn lại', () => {
  it('ô trống = bỏ qua; số hợp lệ; vượt thì báo tối đa; số lẻ / âm thì báo lỗi', () => {
    expect(parseBatchQty('', 5)).toEqual({ qty: 0, error: null })
    expect(parseBatchQty(undefined, 5)).toEqual({ qty: 0, error: null })
    expect(parseBatchQty('5', 5)).toEqual({ qty: 5, error: null })
    expect(parseBatchQty('6', 5).error).toBe('Tối đa 5')
    expect(parseBatchQty('2.5', 5).error).toBeTruthy()
    expect(parseBatchQty('-1', 5).error).toBeTruthy()
    expect(parseBatchQty('abc', 5).error).toBeTruthy()
  })
})

describe('kế hoạch lưu và lý do chặn', () => {
  const rows = batchablePieces([piece('a', 10, 10, 0), piece('b', 10, 10, 0), piece('c', 10, 10, 0)])
  it('chỉ gửi dòng có số > 0, giữ thứ tự bảng', () => {
    const plan = buildBatchPlan(rows, { c: '3', a: '2', b: '' })
    expect(plan.toSend.map((l) => [l.pieceId, l.qty])).toEqual([['a', 2], ['c', 3]])
    expect(plan.hasError).toBe(false)
  })
  it('có dòng vượt thì chặn cả lô', () => {
    const plan = buildBatchPlan(rows, { a: '2', b: '99' })
    expect(plan.hasError).toBe(true)
    expect(batchBlockReason(plan, 'off', 'TRANSFER_CHECK', 0, '')).toBe(BATCH_ERROR_TEXT)
  })
  it('chưa nhập số nào thì chặn; kho bật chưa chọn người thì chặn; chọn xong thì cho', () => {
    expect(batchBlockReason(buildBatchPlan(rows, {}), 'off', 'TRANSFER_CHECK', 0, '')).toBe(BATCH_EMPTY_TEXT)
    const plan = buildBatchPlan(rows, { a: '1' })
    expect(batchBlockReason(plan, 'pick', 'TRANSFER_CHECK', 3, '')).toBeTruthy()
    expect(batchBlockReason(plan, 'pick', 'TRANSFER_CHECK', 3, 'w1')).toBeNull()
    expect(batchBlockReason(plan, 'off', 'TRANSFER_CHECK', 0, '')).toBeNull()
  })
})

describe('chữ nút lưu', () => {
  it('kho bật + đã chọn người: Lưu cho <tên>; chưa chọn: Lưu; kho tắt lô: Lưu; kho tắt hộp Kiểm: Xác nhận', () => {
    expect(batchSaveLabel('pick', 'Lan', false)).toBe('Lưu cho Lan')
    expect(batchSaveLabel('pick', '', false)).toBe('Lưu')
    expect(batchSaveLabel('off', '', false)).toBe('Lưu')
    expect(batchSaveLabel('pick', 'Lan', true)).toBe('Đang lưu...')
    expect(fgSaveLabel('pick', 'Lan')).toBe('Lưu cho Lan')
    expect(fgSaveLabel('pick', '')).toBe('Lưu')
    expect(fgSaveLabel('off', '')).toBe('Xác nhận')
  })
})

describe('gửi tuần tự và gom kết quả', () => {
  const lines = [
    { pieceId: 'a', pieceName: 'A', qty: 2, remaining: 5, error: null },
    { pieceId: 'b', pieceName: 'B', qty: 1, remaining: 5, error: null },
    { pieceId: 'c', pieceName: 'C', qty: 4, remaining: 5, error: null },
  ]
  it('đúng thứ tự, dòng lỗi không chặn dòng sau, ghi câu lỗi của BE', async () => {
    const order: string[] = []
    const res = await runBatch(lines, async (l) => {
      order.push(l.pieceId)
      if (l.pieceId === 'b') throw new Error('Vượt số Hiện có')
    })
    expect(order).toEqual(['a', 'b', 'c'])
    expect(res.map((r) => r.status)).toEqual(['ok', 'error', 'ok'])
    expect(res[1].message).toBe('Vượt số Hiện có')
    expect(summarizeBatch(res)).toEqual({ ok: 2, failed: 1, text: 'Đã lưu 2 mảnh, lỗi 1 mảnh' })
  })
  it('lỗi không có câu thì dùng câu mặc định; tất cả ok / tất cả lỗi', async () => {
    const bad = await runBatch(lines.slice(0, 1), async () => { throw 'x' })
    expect(bad[0].message).toBe('Không lưu được')
    expect(summarizeBatch(bad).text).toBe('Không lưu được 1 mảnh')
    const good = await runBatch(lines, async () => undefined)
    expect(summarizeBatch(good).text).toBe('Đã lưu 3 mảnh')
  })
  it('dòng đã lưu bị xoá khỏi ô nhập, dòng lỗi giữ lại', async () => {
    const res = await runBatch(lines, async (l) => { if (l.pieceId === 'c') throw new Error('x') })
    expect(clearSavedInputs({ a: '2', b: '1', c: '4' }, res)).toEqual({ c: '4' })
  })
})

describe('lỗi mạng / 5xx là "chưa rõ đã lưu chưa"', () => {
  const lines = [
    { pieceId: 'a', pieceName: 'A', qty: 2, remaining: 5, error: null },
    { pieceId: 'b', pieceName: 'B', qty: 3, remaining: 5, error: null },
  ]
  it('nhận ra lỗi mạng (0) và 5xx; lỗi nghiệp vụ 4xx thì không', () => {
    expect(isUnknownOutcome(new ApiError('x', 0, 'x'))).toBe(true)
    expect(isUnknownOutcome(new ApiError('x', 502, 'x'))).toBe(true)
    expect(isUnknownOutcome(new ApiError('x', 400, 'x'))).toBe(false)
    expect(isUnknownOutcome(new Error('x'))).toBe(false)
  })
  it('dòng lỗi mạng ghi câu "Chưa rõ đã lưu chưa", dòng sau vẫn được gửi', async () => {
    const res = await runBatch(lines, async (l) => { if (l.pieceId === 'a') throw new ApiError('mất mạng', 0, 'x') })
    expect(res.map((r) => r.status)).toEqual(['unknown', 'ok'])
    expect(res[0].message).toBe(UNKNOWN_SAVED_TEXT)
    expect(summarizeBatch(res).text).toContain('1 mảnh chưa rõ')
  })
  it('Đã kiểm tăng đúng số vừa gửi thì coi là đã lưu và xoá số; không thì giữ chưa rõ và giữ số', async () => {
    const res = await runBatch(lines, async () => { throw new ApiError('lỗi máy chủ', 503, 'x') })
    const out = resolveUnknown(res, { a: 1, b: 4 }, { a: 3, b: 4 })
    expect(out.map((r) => r.status)).toEqual(['ok', 'unknown'])
    expect(clearSavedInputs({ a: '2', b: '3' }, out)).toEqual({ b: '3' })
  })
  it('tăng khác số vừa gửi thì vẫn chưa rõ', () => {
    const res = [{ pieceId: 'a', pieceName: 'A', qty: 2, status: 'unknown' as const, message: UNKNOWN_SAVED_TEXT }]
    expect(resolveUnknown(res, { a: 1 }, { a: 2 })[0].status).toBe('unknown')
  })
})
