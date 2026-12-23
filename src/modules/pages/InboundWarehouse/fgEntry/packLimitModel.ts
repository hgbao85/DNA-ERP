/**
 * Số thùng đóng được ngay ở màn Đóng gói (23/12/2026). "Còn lại" là theo số lượng lệnh, còn đóng được bao nhiêu thì tuỳ KCS chuyền
 * kiểm đã duyệt tới đâu - BE tính sẵn (availableQty), ở đây chỉ chọn số để chặn và câu giải thích. Không import React / api.
 */
import type { BePackagingProgress } from '../../../../services/packaging-api'

/** BE bản cũ chưa trả availableQty: dùng số còn lại theo lệnh như trước, BE vẫn chặn lúc lưu. */
export function packableNow(p: BePackagingProgress | null | undefined): number {
  return Math.max(0, p?.availableQty ?? p?.remainingQty ?? 0)
}

/** Vì sao số đóng được ngay ít hơn số còn lại của lệnh; null = đóng được hết phần còn lại. */
export function packLimitReason(p: BePackagingProgress | null | undefined): string | null {
  if (!p || packableNow(p) >= p.remainingQty) return null
  const inTransit = p.inTransitQty ?? 0
  const parts: string[] = []
  // Phần đang chuyển tới chỉ là một phần lý do: thấp hơn nữa thì do KCS chuyền kiểm chưa duyệt đủ.
  if (p.setsPassed != null && packableNow(p) < p.remainingQty - inTransit) parts.push(`KCS chuyền kiểm mới duyệt ${p.setsPassed}/${p.totalQty} bộ`)
  if (inTransit > 0) parts.push(`${inTransit} bộ đã đóng gói đang chuyển từ kho khác tới`)
  return parts.length ? parts.join('; ') : null
}
