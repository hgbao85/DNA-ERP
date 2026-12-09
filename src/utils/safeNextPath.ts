/**
 * Trang cần quay lại sau khi đăng nhập (`/login?next=...`, vd link tem QR `/floor?ws=...` khi chưa đăng nhập, 09/12/2026). Chỉ
 * nhận đường dẫn NỘI BỘ bắt đầu bằng đúng 1 dấu "/" - chặn `//trang-ngoai`, `/\trang-ngoai`, `http...` để link không bị dùng
 * chuyển người dùng sang trang lạ.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/'
  return raw
}
