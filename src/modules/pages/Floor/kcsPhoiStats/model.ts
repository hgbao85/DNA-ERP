/**
 * Phần thuần của khối "Lỗi KCS Phôi": làm tròn số, màu theo % lỗi, ngày dd/MM/yyyy và dòng cho Excel.
 * Lỗi (`defect`) = lỗi + đoạn thiếu. Số của cả xưởng theo ngày KCS chấm.
 */
import type { BeKcsPhoiDaily } from '../../../../services/floor-api'

export type KcsDay = BeKcsPhoiDaily['days'][number]
type Cell = string | number

/** Ngưỡng % lỗi (dễ đổi): từ mức đỏ trở lên tô đỏ, từ mức cam trở lên tô cam. */
export const FAIL_PCT_RED = 5
export const FAIL_PCT_AMBER = 2

export const EMPTY = '—'
export const EMPTY_TEXT = 'Chưa có lần KCS chấm nào trong khoảng này'
export const KCS_STATS_SHEET = 'Lỗi KCS Phôi'

export const KCS_NOTE =
  'Tính theo ngày KCS chấm. Lỗi gồm cả đoạn đếm thiếu khi chấm. % lỗi = tổng lỗi / số đoạn KCS đã chấm.'

/** Số làm tròn 1 chữ số lẻ, bỏ ",0" (kiểu VN: 12 hoặc 12,5). */
export function fmtQty(n: number): string {
  const r = Math.round(n * 10) / 10
  return r.toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 1 })
}

/** % lỗi: 1 số lẻ + "%"; null thì "—". */
export function fmtPct(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return EMPTY
  return `${fmtQty(p)}%`
}

export type PctLevel = 'red' | 'amber' | 'none'

export function pctLevel(p: number | null | undefined): PctLevel {
  if (p === null || p === undefined || !Number.isFinite(p)) return 'none'
  if (p >= FAIL_PCT_RED) return 'red'
  if (p >= FAIL_PCT_AMBER) return 'amber'
  return 'none'
}

/** Màu chữ theo mức; không tô thì để mặc định. */
export function pctColor(p: number | null | undefined): string | undefined {
  const l = pctLevel(p)
  if (l === 'red') return 'var(--red)'
  if (l === 'amber') return 'var(--amber)'
  return undefined
}

/** "2026-12-03" -> "03/12/2026"; chuỗi lạ giữ nguyên. */
export function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/** Ngày không có đợt chấm nào (hiện mờ). */
export function isIdleDay(d: Pick<KcsDay, 'checked' | 'defect' | 'reviews'>): boolean {
  return d.reviews === 0 && d.checked === 0 && d.defect === 0
}

/** Có số liệu nào để hiện không. */
export function hasKcsData(data: Pick<BeKcsPhoiDaily, 'totals' | 'days'>): boolean {
  return data.totals.reviews > 0 || data.totals.checked > 0 || data.days.some((d) => !isIdleDay(d))
}

/** "gồm cả thiếu X" dưới số lỗi; rỗng khi không có đoạn thiếu. */
export function shortSubline(short: number): string {
  return short > 0 ? `trong đó thiếu ${fmtQty(short)}` : ''
}

export function kcsStatsFileName(workshopName: string | null | undefined, from: string, to: string): string {
  const slug = (workshopName ?? '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'xuong'
  return `loi-kcs-phoi_${slug}_${from}_${to}.xlsx`
}

const HEAD = ['Ngày', 'Đã chấm', 'Lỗi', 'Thiếu', 'Tổng lỗi', '% lỗi']
const REASON_HEAD = ['Lý do lỗi hay gặp', 'Số đoạn', '% trên tổng lỗi']

const roundCell = (n: number): number => Math.round(n * 10) / 10
const pctCell = (p: number | null): Cell => (p === null ? '' : roundCell(p))

/** Sheet Excel: bảng theo ngày, hàng tổng, bảng lý do, rồi câu giải thích. Ô không có số để trống. */
export function kcsAoa(data: BeKcsPhoiDaily): Cell[][] {
  const rows: Cell[][] = [HEAD]
  for (const d of data.days) {
    rows.push([fmtDate(d.date), roundCell(d.checked), roundCell(d.failed), roundCell(d.short), roundCell(d.defect), pctCell(d.failPct)])
  }
  const t = data.totals
  rows.push(['Tổng', roundCell(t.checked), roundCell(t.failed), roundCell(t.short), roundCell(t.defect), pctCell(t.failPct)])
  rows.push([])
  rows.push(REASON_HEAD)
  for (const r of data.topReasons) rows.push([r.label, roundCell(r.qty), pctCell(r.pctOfDefect)])
  rows.push([])
  rows.push([KCS_NOTE])
  return rows
}
