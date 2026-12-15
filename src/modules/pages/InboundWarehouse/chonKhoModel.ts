import { fmtQty as fmtQtyVi } from '../../../utils/numberFormat'

/**
 * V21 (07/12/2026): tài khoản không gắn kho (Giám đốc, Admin) vào Kho đầu vào phải tự chọn kho để xem
 * (lịch sử kho, văn phòng phẩm). Logic thuần: lọc kho thật, nhớ lựa chọn, gộp phiếu xuất vật tư với phiếu xuất booking
 * (V15) cho khối "Phiếu đã xuất gần đây".
 */
import type { IssueSlip } from '../../../services/issue-slips-api'
import type { ShippedBooking } from '../../../services/booking-shipments-api'

export interface KhoLuaChon { id: string; code: string; name: string; isVirtual?: boolean; isActive?: boolean }

/** Chỉ kho thật, còn dùng: bỏ kho ảo (tồn đầu kỳ, phế liệu, sản xuất, nhà cung cấp...) và kho đã tắt. */
export function khoThat<T extends { isVirtual?: boolean; isActive?: boolean }>(list: readonly T[] | null | undefined): T[] {
  return (list ?? []).filter(w => !w.isVirtual && w.isActive !== false)
}

/** Kho đang xem: tài khoản có kho thì luôn là kho của mình; không có kho thì theo mã đã chọn (không có trong danh sách -> null). */
export function khoDangXem<T extends { code: string }>(scope: string | null, list: readonly T[], pickedCode: string): T | null {
  const code = scope ?? pickedCode
  if (!code) return null
  return list.find(w => w.code === code) ?? null
}

const KEY = 'dna.khoDauVao.khoDangXem'

export function docKhoDaChon(): string {
  try {
    return window.localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function luuKhoDaChon(code: string): void {
  try {
    window.localStorage.setItem(KEY, code)
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua, chỉ không nhớ được lựa chọn */
  }
}

/** Sự kiện cửa sổ: khối xuất booking báo vừa xuất xong để danh sách phiếu đã xuất cùng màn làm mới ngay. */
export const BOOKING_SHIPPED_EVENT = 'dna:booking-shipped'

/** Một dòng "Phiếu đã xuất gần đây": phiếu vật tư hoặc phiếu xuất booking. */
export interface PhieuDaXuatRow {
  key: string
  code: string
  at: string | null
  content: string
  recipient: string
  signedUrls: string[]
  kind: 'ISSUE' | 'BOOKING'
}

const fmtQty = (n: number) => fmtQtyVi(n)

export function issueSlipContent(s: IssueSlip): string {
  return s.lines
    .map(l => `${l.materialCode} ${fmtQty(l.qty)} ${l.unit}${l.lenhCode ? ` (${l.lenhCode})` : l.kind === 'SHARED' ? ' (dùng chung)' : ''}`)
    .join('; ')
}

const time = (iso: string | null) => {
  if (!iso) return 0
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? 0 : t
}

/** Gộp 2 nguồn, mới nhất trước, cắt còn `limit` dòng. Nguồn booking null (route lỗi) thì chỉ còn phiếu vật tư. */
export function gopPhieuDaXuat(
  slips: readonly IssueSlip[] | null | undefined,
  bookings: readonly ShippedBooking[] | null | undefined,
  limit = 30,
): PhieuDaXuatRow[] {
  const a: PhieuDaXuatRow[] = (slips ?? []).map(s => ({
    key: `S:${s.id}`, code: s.code, at: s.issuedAt ?? null, content: issueSlipContent(s),
    recipient: s.recipientName ?? '—', signedUrls: s.signedSlipUrls ?? [], kind: 'ISSUE',
  }))
  const b: PhieuDaXuatRow[] = (bookings ?? []).map(x => ({
    key: `B:${x.id}`, code: x.shipSlipCode, at: x.shippedAt,
    content: `Booking ${x.bookingNo} · ${x.customerName} · ${fmtQty(x.totalQty)} sản phẩm`,
    recipient: '—', signedUrls: x.shipSlipUrls ?? [], kind: 'BOOKING',
  }))
  return [...a, ...b].sort((p, q) => time(q.at) - time(p.at)).slice(0, limit)
}
