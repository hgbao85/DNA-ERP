/**
 * Logic thuần của trang "Sản lượng của tôi" cho công nhân chuyền kiểm / đóng gói (09/12/2026). Thủ kho thành phẩm nhập thay
 * và chọn tên công nhân; công nhân chỉ xem. Tách khỏi giao diện để kiểm thử.
 */

import type { BeMyFgOutput, BeMyFgOutputRow } from '../../../../services/floor-api'

/** BE chỉ cho xem tối đa 62 ngày một lần. */
export const MAX_FG_RANGE_DAYS = 62

const pad = (n: number) => String(n).padStart(2, '0')

/** yyyy-mm-dd theo giờ máy (giờ VN trên máy công nhân). */
export const toDayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Đọc yyyy-mm-dd thành mốc 12:00 trưa (tránh lệch giờ mùa); null nếu sai dạng / ngày không có thật. */
function parseDay(s: string): Date | null {
  if (!DAY_RE.test(s)) return null
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d, 12)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null
}

/** 7 ngày gần nhất (gồm hôm nay). */
export function defaultFgRange(now: Date = new Date()): { from: string; to: string } {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
  return { from: toDayKey(from), to: toDayKey(now) }
}

export type FgPreset = '7d' | 'month' | 'lastMonth'
export const FG_PRESET_LABEL: Record<FgPreset, string> = { '7d': '7 ngày qua', month: 'Tháng này', lastMonth: 'Tháng trước' }

export function fgPresetRange(p: FgPreset, now: Date = new Date()): { from: string; to: string } {
  if (p === '7d') return defaultFgRange(now)
  if (p === 'month') return { from: toDayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: toDayKey(now) }
  return {
    from: toDayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    to: toDayKey(new Date(now.getFullYear(), now.getMonth(), 0)),
  }
}

/** Số ngày của khoảng (tính cả hai đầu); NaN nếu ngày sai. */
export function rangeDays(from: string, to: string): number {
  const a = parseDay(from)
  const b = parseDay(to)
  if (!a || !b) return NaN
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1
}

/** Câu báo lỗi nếu khoảng chọn chưa hợp lệ (cùng quy tắc BE); null = được. */
export function fgRangeError(from: string, to: string): string | null {
  if (!parseDay(from)) return 'Chọn ngày bắt đầu'
  if (!parseDay(to)) return 'Chọn ngày kết thúc'
  const n = rangeDays(from, to)
  if (n < 1) return 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc'
  if (n > MAX_FG_RANGE_DAYS) return `Chỉ xem tối đa ${MAX_FG_RANGE_DAYS} ngày`
  return null
}

export const FG_KIND_LABEL = { TRANSFER_CHECK: 'Chuyền kiểm', PACKAGING: 'Đóng gói' } as const
export const FG_UNIT: Record<BeMyFgOutputRow['kind'], string> = { TRANSFER_CHECK: 'mảnh', PACKAGING: 'thùng' }

const fmtNum = (n: number) => n.toLocaleString('vi-VN')

/** "12 mảnh" / "3 thùng". */
export const fgQtyText = (r: Pick<BeMyFgOutputRow, 'kind' | 'qty'>): string => `${fmtNum(r.qty)} ${FG_UNIT[r.kind]}`

/** Tổng của loại việc của tổ mình (chuyền kiểm: mảnh; đóng gói: thùng); chưa có số thì 0. */
export function fgTotalFor(totals: BeMyFgOutput['totals'] | undefined, kind: BeMyFgOutputRow['kind']): string {
  const t = (totals ?? []).find((x) => x.kind === kind)
  return `${fmtNum(t?.qty ?? 0)} ${t?.unit ?? FG_UNIT[kind]}`
}

/** Dòng chi tiết: "LỆNH · SKU · tên mảnh". */
export function fgRowTitle(r: BeMyFgOutputRow): string {
  return [r.piCode, r.sku, r.pieceName].filter((x): x is string => !!x).join(' · ')
}

/** Gom dòng theo ngày (giữ thứ tự BE: mới nhất trước). */
export function groupFgRowsByDay(rows: readonly BeMyFgOutputRow[]): [string, BeMyFgOutputRow[]][] {
  const map = new Map<string, BeMyFgOutputRow[]>()
  for (const r of rows) {
    const k = toDayKey(new Date(r.at))
    const cur = map.get(k)
    if (cur) cur.push(r)
    else map.set(k, [r])
  }
  return [...map.entries()]
}

/** Số lượng của 1 ngày theo loại, vd "12 mảnh". */
export function fgDayTotal(list: readonly BeMyFgOutputRow[]): string {
  const sum = new Map<BeMyFgOutputRow['kind'], number>()
  for (const r of list) sum.set(r.kind, (sum.get(r.kind) ?? 0) + r.qty)
  return [...sum.entries()].map(([kind, qty]) => fgQtyText({ kind, qty })).join(' · ')
}

/** Mật khẩu công nhân tự đổi: tối thiểu 8 ký tự (cùng luật mật khẩu QLSX đặt). */
export const SELF_PASSWORD_MIN = 8

/** Kiểm đổi mật khẩu của chính mình (BE: mới ≥ 8 ký tự). null = được. */
export function changePasswordError(current: string, next: string, again: string): string | null {
  if (!current) return 'Nhập mật khẩu hiện tại'
  if (next.length < SELF_PASSWORD_MIN) return `Mật khẩu mới tối thiểu ${SELF_PASSWORD_MIN} ký tự`
  if (next !== again) return 'Hai lần nhập mật khẩu mới chưa giống nhau'
  if (next === current) return 'Mật khẩu mới phải khác mật khẩu hiện tại'
  return null
}
