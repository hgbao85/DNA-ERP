// Giai đoạn của 1 SKU ở 2 màn định mức (mảnh / chi tiết) - 18/12/2026.
// Trước đây màn chỉ xét review của nhánh đang xem nên SKU "Mở lại để sửa" đã được KHSX duyệt nhánh và đang chờ Sếp
// vẫn ghi "Đã được duyệt" + nút "Mở lại để sửa". Hàm thuần này xét thêm `status` của SKU và cờ `reopened`.

export type ReopenPhase =
  | 'approved' // nhánh đã duyệt (SKU đã duyệt hẳn, hoặc nhánh khác còn đang làm) - như cũ
  | 'canInput' // chưa có dữ liệu đã nộp, chờ nhập
  | 'pendingKhsx' // đã gửi, chờ KHSX duyệt (SKU làm lần đầu)
  | 'pendingKhsxRevision' // đã gửi, chờ KHSX duyệt (bản sửa lại mã đã duyệt)
  | 'rejected' // KHSX trả về, chờ sửa
  | 'reopenEditing' // đang sửa lại mã đã duyệt (nhánh mở lại, review REJECTED do mở lại)
  | 'waitingBossRevision' // KHSX duyệt xong, chờ Sếp duyệt bản sửa
  | 'waitingBossNew' // SKU mới chưa duyệt lần nào, chờ Sếp duyệt
  | 'approvedInRevision' // nhánh này đã duyệt nhưng mã đang sửa lại nhánh khác, chưa gửi Sếp

export interface ReopenPhaseInput {
  /** Trạng thái SKU (Sku.status). */
  status: string | null | undefined
  /** Cờ Sku.reopened (BE: SKU chưa APPROVED + có bản nháp sao ra + còn bản đang dùng). */
  reopened: boolean | null | undefined
  /** Review của nhánh đang xem (mảnh hoặc chi tiết): 'APPROVED' | 'REJECTED' | khác / rỗng = chưa quyết. */
  review: string | null | undefined
  /** Nhánh đã có dữ liệu đã nộp. */
  hasItems: boolean
}

export function reopenPhase(i: ReopenPhaseInput): ReopenPhase {
  const reopened = !!i.reopened
  if (i.review === 'APPROVED') {
    if (i.status === 'WAITING_BOSS_APPROVAL') return reopened ? 'waitingBossRevision' : 'waitingBossNew'
    if (reopened && i.status !== 'APPROVED') return 'approvedInRevision'
    return 'approved'
  }
  if (i.review === 'REJECTED') return reopened ? 'reopenEditing' : 'rejected'
  if (i.hasItems) return reopened ? 'pendingKhsxRevision' : 'pendingKhsx'
  return 'canInput'
}

export type QuotaRowStatusLite = 'approved' | 'pending' | 'rejected' | 'canInput'

/** Trạng thái rút gọn cho ô lọc / khoá form: SKU chờ Sếp thuộc nhóm "Chờ duyệt", không thuộc "Đã duyệt". */
export function phaseRowStatus(p: ReopenPhase): QuotaRowStatusLite {
  switch (p) {
    case 'approved': return 'approved'
    case 'pendingKhsx':
    case 'pendingKhsxRevision':
    case 'waitingBossRevision':
    case 'approvedInRevision':
    case 'waitingBossNew': return 'pending'
    case 'rejected':
    case 'reopenEditing': return 'rejected'
    default: return 'canInput'
  }
}

/** Chữ thẻ "chờ duyệt" ở danh sách (khổ điện thoại + bảng). */
export function pendingChipLabel(p: ReopenPhase): string {
  if (p === 'waitingBossRevision') return '⏳ Chờ Sếp duyệt (sửa lại)'
  if (p === 'approvedInRevision') return '✓ Đã duyệt (mã đang sửa lại)'
  if (p === 'waitingBossNew') return '⏳ Chờ Sếp duyệt'
  if (p === 'pendingKhsxRevision') return '⏳ Chờ duyệt (sửa lại)'
  return '⏳ Chờ duyệt'
}

export const isWaitingBoss = (p: ReopenPhase) => p === 'waitingBossRevision' || p === 'waitingBossNew'
