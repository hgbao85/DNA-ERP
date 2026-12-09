/** Tóm tắt băng "lệnh đang tạm dừng" (10/12/2026): 1 dòng ngắn, chi tiết nằm sau nút "Xem". */

export function stoppedSummary(count: number): string {
  return `${count} lệnh đang tạm dừng`
}

export const stoppedViewLabel = (open: boolean): string => (open ? 'Ẩn' : 'Xem')

export const STOPPED_EXPLAIN = 'Các lệnh này ẩn khỏi danh sách cho tới khi QLSX bấm "Tiếp tục".'
