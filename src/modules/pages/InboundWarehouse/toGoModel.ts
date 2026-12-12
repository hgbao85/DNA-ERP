/**
 * Tổ gỗ (12/12/2026): phần tính của màn "Tổ gỗ báo mảnh" (ToGoBaoManhPage) - tách riêng để test không cần dựng màn.
 */
import type { GoPlanOrder, GoPlanPiece } from '../../../services/go-batches-api'

export type GoOrderState = 'cho-kcs' | 'dang-lam' | 'du'

export const GO_ORDER_STATE: Record<GoOrderState, { label: string; color: string; bg: string }> = {
  'cho-kcs': { label: 'Chờ KCS', color: 'var(--fg-92400e)', bg: 'var(--bg-fef3c7)' },
  'dang-lam': { label: 'Đang làm', color: 'var(--fg-1d4ed8)', bg: 'var(--bg-dbeafe)' },
  du: { label: 'Đủ mảnh', color: 'var(--fg-166534)', bg: 'var(--bg-dcfce7)' },
}

/** Có lô chờ KCS -> "Chờ KCS"; mọi mảnh đã đạt đủ số cần -> "Đủ mảnh"; còn lại "Đang làm". */
export function goOrderState(order: Pick<GoPlanOrder, 'pieces'>): GoOrderState {
  if (order.pieces.some(p => p.awaitingQcQty > 0)) return 'cho-kcs'
  if (order.pieces.length > 0 && order.pieces.every(p => p.passedQty >= p.plannedQty)) return 'du'
  return 'dang-lam'
}

/** Tổng theo lệnh (mọi mảnh gỗ): đạt / cần, chờ KCS. */
export function goOrderTotals(pieces: GoPlanPiece[]): { planned: number; passed: number; awaiting: number } {
  return pieces.reduce(
    (t, p) => ({ planned: t.planned + p.plannedQty, passed: t.passed + p.passedQty, awaiting: t.awaiting + p.awaitingQcQty }),
    { planned: 0, passed: 0, awaiting: 0 },
  )
}

/** Kiểm số nhập ở ô "Báo" của 1 mảnh: null = hợp lệ; chuỗi = câu báo lỗi ngay dưới ô. Ô trống -> null (chưa nhập). */
export function goQtyError(raw: string, remaining: number): string | null {
  const s = raw.trim()
  if (s === '') return null
  const n = Number(s)
  if (!Number.isInteger(n) || n <= 0) return 'Nhập số nguyên lớn hơn 0'
  if (n > remaining) return `Vượt số còn báo được (${remaining})`
  return null
}

/** Ẩn lệnh đã đủ mảnh (không còn lô chờ KCS) khi bật "Chỉ lệnh còn việc". */
export function visibleGoOrders(orders: GoPlanOrder[], onlyOpen: boolean): GoPlanOrder[] {
  return onlyOpen ? orders.filter(o => goOrderState(o) !== 'du') : orders
}
