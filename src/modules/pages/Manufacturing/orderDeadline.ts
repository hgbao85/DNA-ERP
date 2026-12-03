/**
 * Hạn giao ở "Tổng hợp lệnh SX › Theo lệnh" - hàm thuần, 02/12/2026, cho khớp Bảng mốc (BE milestone-board.rules.ts).
 *
 * Trước 02/12: quá hạn = `new Date(deadline) < new Date()` (so cả giờ, theo giờ máy người xem) và "xong" chỉ khi QLSX đã bấm
 * Kết thúc. Hậu quả: đúng ngày hạn đã tô đỏ "Quá hạn" trong khi Bảng mốc ghi "Hôm nay"; SKU đóng gói đủ nhưng QLSX chưa bấm
 * Kết thúc vẫn đỏ trong khi Bảng mốc coi Hạn giao "Xong".
 */

/** Ngày theo giờ Việt Nam dạng 'YYYY-MM-DD' (so chuỗi được). Hạn lưu kiểu nào (00:00 UTC hay 00:00 giờ VN) cũng ra đúng ngày. */
export const vnDayKey = (d: Date): string => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

/** Quá hạn giao: còn phải giao (chưa Hoàn thành, chưa đóng gói đủ) và NGÀY hạn đã trước NGÀY hôm nay (giờ VN).
 *  Đúng ngày hạn chưa tính là quá (Bảng mốc ghi "Hôm nay"). */
export function isDeliveryOverdue(deadline: string | null | undefined, delivered: boolean, now: Date = new Date()): boolean {
  if (!deadline || delivered) return false
  const d = new Date(deadline)
  if (Number.isNaN(d.getTime())) return false
  return vnDayKey(d) < vnDayKey(now)
}

/** "Hạn giao sớm nhất" của lệnh nhiều SKU: chỉ xét SKU còn phải giao (trước 02/12 lấy cả SKU đã xong nên ô có thể hiện
 *  ngày cũ của SKU đã giao). Còn SKU phải giao mà chưa SKU nào trong số đó có hạn → undefined ("—"), KHÔNG lùi về hạn của SKU
 *  đã giao (QA 03/12). Mọi SKU đã xong thì lấy hạn sớm nhất của tất cả. */
export function earliestOpenDeadline(rows: { deadline?: string | null; delivered: boolean }[]): string | undefined {
  const time = (s: string) => new Date(s).getTime()
  const earliest = (list: string[]) => list.reduce<string | undefined>((min, d) => (min === undefined || time(d) < time(min) ? d : min), undefined)
  const validDates = (list: typeof rows) => list.flatMap(r => (r.deadline && !Number.isNaN(time(r.deadline)) ? [r.deadline] : []))
  const open = rows.filter(r => !r.delivered)
  return earliest(validDates(open.length > 0 ? open : rows))
}
