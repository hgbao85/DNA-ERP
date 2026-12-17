import type { Notification } from '../types/admin'

/**
 * Tin tạo trước mốc này (so với lúc kiểm) không bật ô nổi nữa - vẫn nằm ở chuông / "Cần xử lý".
 * 17/12/2026 (Q2 review QLSX): có tin mới loại thông tin thì số chưa đọc tăng, đường poll lấy 5 tin chưa đọc và bật
 * tin CẢNH BÁO đầu tiên - kể cả tin của 2 ngày trước ("Tiến độ hôm nay: …" ngày 15/12) → số cũ hiện như mới.
 * 10 phút: rộng hơn chu kỳ poll khi mất realtime (30 giây) và đủ chịu đồng hồ máy lệch vài phút; lệch hơn thì chỉ
 * không bật ô (chuông vẫn có) - lệch về phía an toàn.
 */
export const TOAST_MAX_AGE_MS = 10 * 60_000

/** Tin còn "mới" để bật ô: createdAt (giờ máy chủ) không cũ hơn TOAST_MAX_AGE_MS so với `nowMs`. Ở "tương lai" (máy chậm giờ) vẫn tính mới. */
export function isFreshForToast(createdAt: string, nowMs: number): boolean {
  const t = Date.parse(createdAt)
  return Number.isFinite(t) && nowMs - t <= TOAST_MAX_AGE_MS
}

/**
 * Chọn tin để bật ô nổi khi số chưa đọc TĂNG (đường poll của useNotifications): tin cảnh báo / nghiêm trọng đầu tiên
 * trong vài tin chưa đọc mới nhất, phiên này chưa bật, và còn mới (xem TOAST_MAX_AGE_MS). Không có thì null.
 */
export function pickToast(
  items: readonly Notification[],
  toasted: ReadonlySet<string>,
  nowMs: number,
): Notification | null {
  return (
    items.find(
      (n) =>
        (n.severity === 'WARNING' || n.severity === 'CRITICAL') &&
        !toasted.has(n.id) &&
        isFreshForToast(n.createdAt, nowMs),
    ) ?? null
  )
}
