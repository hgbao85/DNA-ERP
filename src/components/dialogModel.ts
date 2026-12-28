/** Phần tính toán thuần của lớp nền hộp thoại (DialogOverlay) - tách riêng để test không cần DOM. */

export interface TrackedField { initial: string; last: string }

/** Có ô nào đang khác giá trị lúc người dùng bắt đầu sửa không (gõ rồi xoá về như cũ = chưa sửa gì). */
export function hasUnsaved(fields: Iterable<TrackedField>, picked: boolean): boolean {
  if (picked) return true
  for (const f of fields) if (f.last !== f.initial) return true
  return false
}

/** Vị trí ô nhận con trỏ khi bấm Tab ở mép hộp thoại; null = để trình duyệt tự xử lý. `current` = -1 khi con trỏ ở ngoài. */
export function trapIndex(count: number, current: number, backwards: boolean): number | null {
  if (count === 0) return null
  if (current === -1) return backwards ? count - 1 : 0
  if (backwards && current === 0) return count - 1
  if (!backwards && current === count - 1) return 0
  return null
}
