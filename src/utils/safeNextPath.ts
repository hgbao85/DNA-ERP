/**
 * Trang cần quay lại sau khi đăng nhập (`/login?next=...`, vd link tem QR `/floor?ws=...` khi chưa đăng nhập, 09/12/2026). Chỉ
 * nhận đường dẫn NỘI BỘ bắt đầu bằng đúng 1 dấu "/" - chặn `//trang-ngoai`, `/\trang-ngoai`, `/<tab>/trang-ngoai`, `http...`
 * để link không bị dùng chuyển người dùng sang trang lạ. Ký tự điều khiển (tab, xuống dòng...) bị trình duyệt bỏ khi phân tích
 * địa chỉ nên bị chặn hẳn.
 */
const CONTROL_OR_BACKSLASH = /[\u0000-\u001F\u007F\\]/
const PROBE_ORIGIN = 'http://x.local'

export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || CONTROL_OR_BACKSLASH.test(raw)) return '/'
  try {
    if (new URL(raw, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return '/'
  } catch {
    return '/'
  }
  return raw
}
