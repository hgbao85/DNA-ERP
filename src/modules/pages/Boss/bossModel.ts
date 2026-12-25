// Gói màn Sếp (10/12/2026): hàm thuần cho phân hệ Giám đốc - menu, trang "Xem nhanh", "Đã từ chối", nút gửi lại tin sáng.
// Không gọi API, không đụng React (vitest môi trường node). Câu chữ theo spec việc 3, 5, 7.
import type {
  BossDelivery,
  BossDeliveryRow,
  BossDigestResendResult,
  BossMaterialDueRow,
  BossMaterialsDue,
  BossPendingApprovals,
  BossRejectionRow,
  BossRejectionSku,
  BossRejectionsQuery,
} from '../../../services/boss-api'
import { remainTotalNote } from '../../../utils/numberFormat'
import { fmtDay } from './duyetDoiMoc'

// ── Menu ────────────────────────────────────────────────────────────────────────

export type BossPage =
  | 'xem-nhanh' | 'cho-duyet' | 'thong-ke' | 'tien-do-theo-ngay' | 'sku-list' | 'vat-tu'
  | 'thieu-theo-ngay' | 'kho' | 'loi-kcs-phoi' | 'da-tu-choi'

export type BossNavGroup = 'dieu-hanh' | 'san-xuat' | 'vat-tu-kho' | 'chat-luong'

/** 4 nhóm menu (thứ tự hiện ra) + tiêu đề nhóm. */
export const BOSS_NAV_GROUPS: { key: BossNavGroup; label: string }[] = [
  { key: 'dieu-hanh', label: 'Điều hành' },
  { key: 'san-xuat', label: 'Sản xuất' },
  { key: 'vat-tu-kho', label: 'Vật tư & kho' },
  { key: 'chat-luong', label: 'Chất lượng & lịch sử' },
]

/** Thứ tự menu Giám đốc: "Xem nhanh" đầu tiên, 6 mục cũ giữ nguyên thứ tự, 3 mục mới xen / cuối. Mỗi mục thuộc đúng 1 nhóm. */
export const BOSS_NAV: { id: BossPage; label: string; group: BossNavGroup }[] = [
  { id: 'xem-nhanh', label: 'Xem nhanh', group: 'dieu-hanh' },
  { id: 'cho-duyet', label: 'Tổng hợp chờ duyệt', group: 'dieu-hanh' },
  { id: 'thong-ke', label: 'Tổng hợp lệnh SX', group: 'san-xuat' },
  { id: 'tien-do-theo-ngay', label: 'Tiến độ theo ngày', group: 'san-xuat' },
  { id: 'sku-list', label: 'Danh sách SKU', group: 'san-xuat' },
  { id: 'vat-tu', label: 'Tổng hợp vật tư', group: 'vat-tu-kho' },
  { id: 'thieu-theo-ngay', label: 'Thiếu theo ngày', group: 'vat-tu-kho' },
  { id: 'kho', label: 'Tổng hợp kho', group: 'vat-tu-kho' },
  { id: 'loi-kcs-phoi', label: 'Lỗi KCS Phôi', group: 'chat-luong' },
  { id: 'da-tu-choi', label: 'Đã từ chối', group: 'chat-luong' },
]

/**
 * 11/12/2026 (IT chốt bỏ trang chọn phân hệ): Giám đốc sang phân hệ khác qua nhóm "Phân hệ khác" cuối menu Giám đốc.
 * Thứ tự + tên như các thẻ của trang chọn phân hệ cũ; chỉ gồm phân hệ đã làm mà Giám đốc mở được.
 */
export const BOSS_OTHER_MODULES: { id: 'sales' | 'production_plan' | 'purchasing' | 'inbound_warehouse' | 'production'; label: string }[] = [
  { id: 'sales', label: 'Bán hàng' },
  { id: 'production_plan', label: 'Kế hoạch SX' },
  { id: 'purchasing', label: 'Mua hàng' },
  { id: 'inbound_warehouse', label: 'Kho đầu vào' },
  { id: 'production', label: 'Sản xuất' },
]

export const BOSS_PAGE_VALUES: BossPage[] = BOSS_NAV.map(n => n.id)
export const DEFAULT_BOSS_PAGE: BossPage = 'xem-nhanh'

export const isBossPage = (v: string | null | undefined): v is BossPage => !!v && (BOSS_PAGE_VALUES as string[]).includes(v)

/** Trang mở theo `?p=`; không có / sai thì vào "Xem nhanh". */
export const resolveBossPage = (urlPage: string | null | undefined): BossPage => (isBossPage(urlPage) ? urlPage : DEFAULT_BOSS_PAGE)

export type ChoDuyetFilterKey = 'sku-moi' | 'lenh-sx' | 'doi-moc' | 'huy-lenh'

/** Đích bấm từ thẻ Xem nhanh: trang + (nút lọc của Tổng hợp chờ duyệt) + (chế độ xem của Tổng hợp lệnh SX). */
export interface BossTarget {
  page: BossPage
  filter?: ChoDuyetFilterKey
  view?: 'moc'
}

/** Đích bấm là màn của phân hệ khác (đường dẫn đầy đủ). */
export interface BossLinkTarget {
  href: string
}

/** Thẻ 3 "Vật tư tới hạn chót chưa về" mở màn "Vật tư cần về" (Kế hoạch SX), tab "Cần về", lọc "Tất cả" để thấy đủ dòng quá hạn / hạn hôm nay. */
export const MATERIALS_DUE_TARGET: BossLinkTarget = { href: '/?m=production_plan&p=vat-tu-can-ve&view=all' }

/** Dựng query khi bấm mục menu: chỉ giữ `m` và `p` (bỏ filter / view / focus... của trang trước). */
export function bossMenuQuery(currentQuery: string, page: BossPage): string {
  const old = new URLSearchParams(currentQuery)
  const params = new URLSearchParams()
  const m = old.get('m')
  if (m) params.set('m', m)
  params.set('p', page)
  return params.toString()
}

/** Dựng query mới khi nhảy tới `target`: chỉ giữ `m`, đặt `p`, và `filter` / `view` mà đích cần (không để sót của trang trước). */
export function buildBossQuery(currentQuery: string, target: BossTarget): string {
  const params = new URLSearchParams(bossMenuQuery(currentQuery, target.page))
  if (target.filter) params.set('filter', target.filter)
  if (target.view) params.set('view', target.view)
  return params.toString()
}

// ── Thẻ 1: chờ Giám đốc duyệt ──────────────────────────────────────────────────

export interface PendingLine {
  key: string
  label: string
  /** Chữ đầy đủ, vd "Lệnh SX 2 lệnh (4 SKU)". */
  text: string
  count: number
  target: BossTarget
}

export function pendingLines(p: BossPendingApprovals): PendingLine[] {
  const { lenh, sku } = p.productionOrders
  return [
    { key: 'sku-moi', label: 'SKU mới', text: `SKU mới ${p.skuNew}`, count: p.skuNew, target: { page: 'cho-duyet', filter: 'sku-moi' } },
    { key: 'lenh-sx', label: 'Lệnh SX', text: `Lệnh SX ${lenh} lệnh (${sku} SKU)`, count: sku, target: { page: 'cho-duyet', filter: 'lenh-sx' } },
    { key: 'doi-moc', label: 'Đổi mốc', text: `Đổi mốc ${p.deadlineChange}`, count: p.deadlineChange, target: { page: 'cho-duyet', filter: 'doi-moc' } },
    { key: 'huy-lenh', label: 'Huỷ lệnh', text: `Huỷ lệnh ${p.orderCancel}`, count: p.orderCancel, target: { page: 'cho-duyet', filter: 'huy-lenh' } },
  ]
}

/** Tách dòng chờ duyệt: nhãn + (chi tiết nếu có) + số hiện ở nhãn bên phải. Vd Lệnh SX: "Lệnh SX", "2 lệnh", 4. */
export function pendingRowParts(p: BossPendingApprovals): { key: string; label: string; detail: string | null; count: number; target: BossTarget }[] {
  const { lenh, sku } = p.productionOrders
  return pendingLines(p).map(l => ({
    key: l.key,
    label: l.label,
    detail: l.key === 'lenh-sx' ? `${lenh} lệnh (${sku} SKU)` : null,
    count: l.count,
    target: l.target,
  }))
}

/** "SKU mới 2 · Lệnh SX 2 lệnh (4 SKU) · Đổi mốc 1 · Huỷ lệnh 0". */
export const pendingSummaryText = (p: BossPendingApprovals): string => pendingLines(p).map(l => l.text).join(' · ')

/** Tổng thẻ 1 = số đỏ trên menu "Tổng hợp chờ duyệt": tự cộng lại từ 4 số (không tin `total` lệch). */
export const pendingTotal = (p: BossPendingApprovals): number => p.skuNew + p.productionOrders.sku + p.deadlineChange + p.orderCancel

/**
 * Xem nhanh tải lại khi số việc chờ duyệt ĐỔI (vừa duyệt / từ chối xong) để thẻ 1 khớp số đỏ menu. Rà màn 23/12: mốc cũ khởi tạo
 * bằng 0 trước khi `/me/work-queue` về, nên lúc mở màn số về lần đầu (vd 1) bị coi là "đổi" và màn tải 2 lần (BE ~1.500 truy
 * vấn / lần). Nay: chưa về thì chờ; về lần đầu chỉ lấy mốc; từ đó mới so.
 */
export function queueRefetchStep(prev: number | null, loaded: boolean, total: number): { prev: number | null; refetch: boolean } {
  if (!loaded) return { prev, refetch: false }
  if (prev === null) return { prev: total, refetch: false }
  return { prev: total, refetch: prev !== total }
}

/** "Tình hình hôm nay, Thứ Năm 11/12/2026 · cập nhật lúc 08:05". */
export function overviewSubtitle(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const wd = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][now.getDay()]
  return `Tình hình hôm nay, ${wd} ${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()} · cập nhật lúc ${two(now.getHours())}:${two(now.getMinutes())}`
}

// ── Thẻ 2: lệnh trễ / sắp trễ hạn giao ─────────────────────────────────────────

/** Trễ trước, rồi theo số ngày tăng dần (trễ nhiều nhất / sắp tới nhất lên đầu); không đổi mảng gốc. */
export function sortDeliveryRows(rows: BossDeliveryRow[]): BossDeliveryRow[] {
  const rank = (r: BossDeliveryRow) => (r.status === 'LATE' ? 0 : 1)
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.daysLeft - b.daysLeft)
}

/** "Trễ 1 lệnh · Sắp trễ 1 lệnh"; cả hai bằng 0 thì "Không có". */
export function deliveryHeadline(d: BossDelivery): string {
  if (d.late === 0 && d.dueSoon === 0) return 'Không có'
  return `Trễ ${d.late} lệnh · Sắp trễ ${d.dueSoon} lệnh`
}

/** "Chưa biết tình trạng đóng gói của N lệnh" hoặc null khi không có. */
export const deliveryUnknownText = (d: BossDelivery): string | null =>
  d.unknown > 0 ? `Chưa biết tình trạng đóng gói của ${d.unknown} lệnh` : null

/** "Trễ 2 ngày" / "Còn 1 ngày" / "Hạn giao hôm nay". */
export function deliveryDaysText(r: Pick<BossDeliveryRow, 'status' | 'daysLeft'>): string {
  if (r.status === 'LATE' || r.daysLeft < 0) return `Trễ ${Math.abs(r.daysLeft)} ngày`
  if (r.daysLeft === 0) return 'Hạn giao hôm nay'
  return `Còn ${r.daysLeft} ngày`
}

export const deliveryRowSkuText = (r: BossDeliveryRow): string => r.skuCodes.join(', ')

// ── Thẻ 3: vật tư tới hạn chót chưa về ─────────────────────────────────────────

/** "Quá hạn 1 · Hạn hôm nay 1"; cả hai bằng 0 thì "Không có". */
export function materialsHeadline(m: BossMaterialsDue): string {
  if (m.overdue === 0 && m.deadlineToday === 0) return 'Không có'
  return `Quá hạn ${m.overdue} · Hạn hôm nay ${m.deadlineToday}`
}

const fmtQty = (n: number): string => (Number.isFinite(n) ? n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '')

/** "Còn thiếu 12,5 m". Vật tư đếm (cái, tấm, cuộn...): số của dòng giữ lẻ, thêm "(cả vật tư còn thiếu 4 cuộn)" - tổng đã làm tròn lên. */
export function materialRemainText(r: BossMaterialDueRow): string {
  const base = `Còn thiếu ${fmtQty(r.remainingQty)} ${r.unit}`.trim()
  const total = remainTotalNote(r)
  return total ? `${base} (${total})` : base
}

export const materialOrderedText = (r: BossMaterialDueRow): string => (r.ordered ? 'Đã đặt NCC' : 'Chưa đặt')

/** "Quá hạn 2 ngày" / "Hạn chót hôm nay" / "Còn N ngày". */
export function materialDaysText(r: Pick<BossMaterialDueRow, 'daysLeft'>): string {
  if (r.daysLeft < 0) return `Quá hạn ${Math.abs(r.daysLeft)} ngày`
  if (r.daysLeft === 0) return 'Hạn chót hôm nay'
  return `Còn ${r.daysLeft} ngày`
}

/** Ngày hạn 'dd/mm' (đã có sẵn ở duyetDoiMoc). */
export const fmtDeadline = (v: string | null | undefined): string => fmtDay(v)

// ── Đã từ chối ──────────────────────────────────────────────────────────────────

export const REJECTION_PAGE_SIZE = 50
export const NO_REASON_TEXT = 'Không ghi lý do'

/** Lý do rỗng / toàn khoảng trắng / null -> "Không ghi lý do". */
export function rejectionReasonText(reason: string | null | undefined): string {
  const t = (reason ?? '').trim()
  return t === '' ? NO_REASON_TEXT : t
}

/** Mã lệnh; lệnh cũ lấy từ nhật ký không có mã thì "không còn". */
export const rejectionLenhText = (r: Pick<BossRejectionRow, 'lenhDisplayCode'>): string => r.lenhDisplayCode?.trim() || 'không còn'

/** "MY-313 · Bàn tròn" (thiếu tên thì chỉ mã). */
export function rejectionSkuTitle(s: BossRejectionSku): string {
  const name = rejectionSkuNameShown(s)
  return name ? `${s.skuCode} · ${name}` : s.skuCode
}

/** Tên SKU trùng mã (không phân biệt hoa thường, bỏ khoảng trắng 2 đầu) thì coi như không có tên. */
export const rejectionSkuNameShown = (s: BossRejectionSku): string => {
  const name = (s.skuName ?? '').trim()
  return name.toLowerCase() === (s.skuCode ?? '').trim().toLowerCase() ? '' : name
}

/** Dòng phụ của 1 SKU: "SL 120 · PO-01 · Khách A"; bỏ phần trống. */
export function rejectionSkuMeta(s: BossRejectionSku): string {
  const parts: string[] = []
  if (s.quantity !== null && s.quantity !== undefined) parts.push(`SL ${fmtQty(s.quantity)}`)
  if (s.poCode) parts.push(s.poCode)
  if (s.customerName) parts.push(s.customerName)
  return parts.join(' · ')
}

/** Nhãn nguồn: chỉ bản ghi lấy lại từ nhật ký mới có nhãn. */
export const rejectionSourceLabel = (r: Pick<BossRejectionRow, 'source'>): string | null => (r.source === 'NHAT_KY' ? 'lấy từ nhật ký' : null)

/** Lỗi khoảng ngày (null = hợp lệ). Bỏ trống 1 đầu là được. Cho phép từ = đến. */
export function rejectionRangeError(from: string, to: string): string | null {
  if (from && to && from > to) return 'Ngày bắt đầu phải trước ngày kết thúc'
  return null
}

/** Tham số gọi API: bỏ ngày trống; cursor chỉ có khi "Xem thêm". */
export function buildRejectionQuery(kind: BossRejectionsQuery['kind'], from: string, to: string, cursor?: string | null): BossRejectionsQuery {
  const q: BossRejectionsQuery = { kind }
  if (from) q.from = from
  if (to) q.to = to
  if (cursor) q.cursor = cursor
  return q
}

/** Nối trang sau vào danh sách đang có, bỏ dòng trùng id (giữ thứ tự BE: mới nhất trước). */
export function mergeRejectionPages(current: BossRejectionRow[], next: BossRejectionRow[]): BossRejectionRow[] {
  const seen = new Set(current.map(r => r.id))
  return [...current, ...next.filter(r => !seen.has(r.id))]
}

export const rejectionEmptyText = (kind: BossRejectionsQuery['kind'], filtered: boolean): string => {
  const what = kind === 'SKU' ? 'mã hàng mới' : 'lệnh sản xuất'
  return filtered ? `Không có ${what} nào bị từ chối trong khoảng ngày đã chọn.` : `Chưa có ${what} nào bị từ chối.`
}

// ── Admin: gửi lại tin sáng ─────────────────────────────────────────────────────

/** Kết quả gửi lại bằng lời thường. */
export function digestResendText(r: BossDigestResendResult): string {
  const day = fmtDay(r.dayKey)
  if (!r.sent) return `Chưa gửi tin sáng ngày ${day}: ${r.reason?.trim() || 'Không có gì để báo hôm nay'}.`
  return `Đã gửi lại tin sáng ngày ${day} cho ${r.recipients} người, ${r.itemCount} mục để biết.`
}
