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

/** Dòng "Nhập thay" của tài khoản thống kê: các tổ kèm xưởng được nhập; chưa gắn xưởng thì nhập được cho mọi xưởng. */
export const statsLine = (stagesText: string, workshopName: string | null | undefined): string | null =>
  stagesText ? `${stagesText} · ${workshopName ?? 'Mọi xưởng'}` : null

/**
 * Nội dung gửi khi lưu hộp "Nhập thay" / "Xưởng". Công nhân chỉ gửi xưởng. QLSX / KCS chỉ gửi tổ (xưởng phụ trách của họ sửa ở
 * form tài khoản). Tài khoản thống kê gửi cả hai; bỏ hết tổ thì bỏ luôn xưởng.
 */
export function statsAccessPayload<S extends string>(
  p: { isFloorWorker?: boolean; workshopByRole: boolean; stages: S[]; workshopId: string },
): { statsStages?: S[]; workshopId?: string | null } {
  if (p.isFloorWorker) return { workshopId: p.workshopId || null }
  if (p.workshopByRole) return { statsStages: p.stages }
  return { statsStages: p.stages, workshopId: p.stages.length > 0 ? p.workshopId || null : null }
}

/** Nút ở cột Chức năng: tài khoản công nhân chỉ chọn xưởng, tài khoản thường chọn tổ nhập thay. */
export const statsButtonLabel = (isFloorWorker: boolean | undefined): string => (isFloorWorker ? 'Xưởng' : 'Nhập thay')

/** Tiêu đề hộp mở từ nút trên. */
export const statsModalTitle = (isFloorWorker: boolean | undefined): string =>
  isFloorWorker ? 'Xưởng của công nhân' : 'Nhập sản lượng thay công nhân'
