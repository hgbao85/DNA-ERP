/**
 * Logic thuần của mục "Nhận sắt" trên màn "Nhập sản lượng" (09/12/2026): người thống kê nhận sắt thay tem "Khu nhận sắt".
 * Ai thấy mục này, đọc ô "Số cây thực nhận", dựng câu xác nhận.
 */

import { receiveVerdict, type ReceiveVerdict } from '../Floor/floorUi'
import type { BeEntryWorkshop } from '../../../services/floor-entry-api'

/** Mục "Nhận sắt" chỉ hiện với tài khoản có tổ Phôi trong `statsStages` hoặc Admin. */
export function canReceiveSteel(user: { role?: string | null; statsStages?: readonly string[] | null } | null | undefined): boolean {
  if (!user) return false
  return user.role === 'ADMIN' || (user.statsStages ?? []).includes('PHOI')
}

/** Giữ lại chữ số (tối đa 5 ký tự) khi gõ vào ô số cây. */
export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '').slice(0, 5)
}

/** Ô số cây BẮT BUỘC: người nhận đếm rồi gõ (luật màn Khu nhận sắt cũ). Trống / 0 thì chưa gửi được. */
export function receiveCountOf(text: string, issued: number): { count: number | null; verdict: ReceiveVerdict } {
  const verdict = receiveVerdict(text, issued)
  const ok = verdict.kind === 'exact' || verdict.kind === 'short' || verdict.kind === 'over'
  return { count: ok ? Number(text) : null, verdict }
}

export interface ReceiveConfirmView {
  /** Số cây sẽ ghi nhận. */
  count: number
  /** Chênh so với số kho xuất (đếm − xuất). */
  diff: number
  /** Lệch số thì cần cảnh báo. */
  warn: boolean
  text: string
}

/** Câu trong hộp xác nhận. */
export function receiveConfirm(count: number, issued: number): ReceiveConfirmView {
  const n = count
  const diff = n - issued
  if (diff === 0) {
    return { count: n, diff, warn: false, text: `Nhận đúng ${issued} cây kho đã xuất. Xác nhận đã nhận?` }
  }
  const lech = diff < 0 ? `thiếu ${-diff}` : `thừa ${diff}`
  return {
    count: n,
    diff,
    warn: true,
    text: `Nhận ${n} cây, kho xuất ${issued} cây: ${lech} cây. Kho và quản lý sẽ được báo. Bạn đã đếm kỹ chưa?`,
  }
}

/** Xưởng chọn sẵn khi chỉ có đúng 1 xưởng. */
export function defaultSteelWorkshopId(workshops: readonly Pick<BeEntryWorkshop, 'id'>[] | null | undefined): string | null {
  return workshops && workshops.length === 1 ? workshops[0].id : null
}
