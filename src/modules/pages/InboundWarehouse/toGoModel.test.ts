import { describe, expect, it } from 'vitest'
import type { GoPlanOrder, GoPlanPiece } from '../../../services/go-batches-api'
import { goOrderState, goOrderTotals, goQtyError, visibleGoOrders } from './toGoModel'

const piece = (over: Partial<GoPlanPiece>): GoPlanPiece => ({
  pieceId: '341', pieceCode: 'CG', pieceName: 'Chân gỗ', qtyPerUnit: 4, plannedQty: 8,
  reportedQty: 0, awaitingQcQty: 0, passedQty: 0, failedQty: 0, shortQty: 0, remainingQty: 8, ...over,
})
const order = (pieces: GoPlanPiece[], over: Partial<GoPlanOrder> = {}): GoPlanOrder => ({
  productionOrderId: '129', productionInvoiceId: '140', piCode: 'PI-2026-140', salesOrderCode: null,
  sku: 'PB-GO1', productName: 'Bàn gỗ', orderQty: 2, floorStage: 'ACTIVE', canReport: true,
  pieces, history: [], ...over,
})

describe('goOrderState', () => {
  it('có lô chờ KCS -> Chờ KCS (kể cả khi các mảnh khác đã đủ)', () => {
    expect(goOrderState(order([piece({ awaitingQcQty: 2 }), piece({ pieceId: '340', plannedQty: 2, passedQty: 2 })]))).toBe('cho-kcs')
  })
  it('mọi mảnh đạt đủ số cần -> Đủ mảnh; thiếu 1 mảnh -> Đang làm', () => {
    expect(goOrderState(order([piece({ passedQty: 8 }), piece({ pieceId: '340', plannedQty: 2, passedQty: 2 })]))).toBe('du')
    expect(goOrderState(order([piece({ passedQty: 7 }), piece({ pieceId: '340', plannedQty: 2, passedQty: 2 })]))).toBe('dang-lam')
  })
  it('lệnh không có mảnh gỗ nào -> Đang làm (không coi là đủ)', () => {
    expect(goOrderState(order([]))).toBe('dang-lam')
  })
})

describe('goOrderTotals', () => {
  it('cộng cần / đạt / chờ KCS mọi mảnh gỗ', () => {
    expect(goOrderTotals([piece({ passedQty: 5, awaitingQcQty: 2 }), piece({ plannedQty: 2, passedQty: 2 })]))
      .toEqual({ planned: 10, passed: 7, awaiting: 2 })
  })
})

describe('goQtyError', () => {
  it('ô trống chưa báo lỗi; số hợp lệ trong số còn báo được -> null', () => {
    expect(goQtyError('', 5)).toBeNull()
    expect(goQtyError(' 5 ', 5)).toBeNull()
  })
  it('số không nguyên / <= 0 / vượt số còn báo được -> câu lỗi', () => {
    expect(goQtyError('0', 5)).toBe('Nhập số nguyên lớn hơn 0')
    expect(goQtyError('1.5', 5)).toBe('Nhập số nguyên lớn hơn 0')
    expect(goQtyError('abc', 5)).toBe('Nhập số nguyên lớn hơn 0')
    expect(goQtyError('6', 5)).toBe('Vượt số còn báo được (5)')
  })
})

describe('visibleGoOrders', () => {
  it('"Chỉ lệnh còn việc" ẩn lệnh đủ mảnh, giữ lệnh chờ KCS / đang làm', () => {
    const du = order([piece({ passedQty: 8 })], { productionOrderId: '1' })
    const cho = order([piece({ passedQty: 6, awaitingQcQty: 2 })], { productionOrderId: '2' })
    const lam = order([piece({})], { productionOrderId: '3' })
    expect(visibleGoOrders([du, cho, lam], true).map(o => o.productionOrderId)).toEqual(['2', '3'])
    expect(visibleGoOrders([du, cho, lam], false)).toHaveLength(3)
  })
})
