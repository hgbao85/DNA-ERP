/**
 * Cột "Chức năng" của trang Người dùng (10/12/2026): tách thành các dòng riêng cho dễ đọc - chức năng / xưởng, rồi
 * "Nhập thay: Phôi, Hàn", rồi kho. Hàm thuần để kiểm thử; UsersPage dựng các mảnh chữ rồi gọi ở đây.
 */

export function functionLines(parts: { main: string[]; stats: string | null; warehouse: string | null }): string[] {
  const lines: string[] = []
  if (parts.main.length > 0) lines.push(parts.main.join(', '))
  if (parts.stats) lines.push(`Nhập thay: ${parts.stats}`)
  if (parts.warehouse) lines.push(parts.warehouse)
  return lines.length > 0 ? lines : ['—']
}

/** Nút ở cột Chức năng: tài khoản công nhân chỉ chọn xưởng, tài khoản thường chọn tổ nhập thay. */
export const statsButtonLabel = (isFloorWorker: boolean | undefined): string => (isFloorWorker ? 'Xưởng' : 'Nhập thay')

/** Tiêu đề hộp mở từ nút trên. */
export const statsModalTitle = (isFloorWorker: boolean | undefined): string =>
  isFloorWorker ? 'Xưởng của công nhân' : 'Nhập sản lượng thay công nhân'
