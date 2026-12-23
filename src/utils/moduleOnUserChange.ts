/**
 * Phân hệ cần mở khi tài khoản đổi / nạp lại (src/app/page.tsx) - tách hàm thuần để test (22/12/2026).
 *
 * Trước đây mọi tài khoản không phải Giám đốc bị kéo về phân hệ mặc định mỗi lần nạp. Nay Admin được mở thêm
 * Kinh doanh / Kế hoạch SX (làm thay), nên F5 ở đó phải GIỮ nguyên. Đổi sang tài khoản khác thì về phân hệ mặc định.
 */
export function moduleToOpenForUser(args: {
  /** Phân hệ đang mở (state). */
  activeModule: string | null
  /** true = cùng tài khoản với lần xét trước (hoặc lần nạp đầu tiên). */
  sameUser: boolean
  /** Tài khoản có được mở `activeModule` không (canOpenModule). */
  canOpenActive: boolean
  /** Phân hệ mặc định của tài khoản (resolveDefaultModule). */
  defaultModule: string | null
}): string | null {
  const { activeModule, sameUser, canOpenActive, defaultModule } = args
  if (sameUser && activeModule && canOpenActive) return activeModule
  return defaultModule
}
