// Hàm THUẦN của tab "Thiếu theo ngày" (Vật tư cần về): lọc, tóm tắt, định dạng, màu theo ngày thiếu.
// Mọi con số do BE (`GET /materials-shortage`) tính sẵn; ở đây chỉ trình bày.
import type { MaterialShortageRow, MaterialsShortageResponse } from '../../../services/materials-shortage-api'
import { fmtQtyDisplay } from '../../../utils/numberFormat'
import { fmtDayMonth, fmtQty } from './vatTuCanVe'

export const HORIZON_OPTIONS = [7, 14, 30] as const
export const DEFAULT_HORIZON = 14

/** Mức nhấn ngày thiếu: urgent = ≤ hôm nay + 2 (đỏ đậm), soon = còn lại (cam), none = không thiếu. */
export type ShortTone = 'urgent' | 'soon' | 'none'

const dayNum = (d: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN
}

/** Màu theo ngày thiếu so với hôm nay (cả hai dạng 'yyyy-MM-dd'): ≤ hôm nay + 2 → đỏ đậm, sau đó → cam. */
export function shortTone(firstShortDay: string | null, today: string): ShortTone {
  if (!firstShortDay) return 'none'
  const diff = dayNum(firstShortDay) - dayNum(today)
  if (!Number.isFinite(diff)) return 'soon'
  return diff <= 2 ? 'urgent' : 'soon'
}

const norm = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/** Lọc theo "chỉ vật tư thiếu" + ô tìm mã / tên (không phân biệt dấu, hoa thường). Giữ thứ tự BE. */
export function filterRows(rows: MaterialShortageRow[], onlyShort: boolean, search: string): MaterialShortageRow[] {
  const q = norm(search.trim())
  return rows.filter((r) => {
    // Dòng tồn chung âm luôn giữ (kho cần đếm lại) dù chưa có ngày thiếu.
    if (onlyShort && !r.firstShortDay && !r.negativeStock) return false
    if (!q) return true
    return norm(r.code).includes(q) || norm(r.name).includes(q)
  })
}

/** "N vật tư sẽ thiếu trong 14 ngày tới · sớm nhất dd/mm" hoặc câu không thiếu. */
export function summaryText(rows: MaterialShortageRow[], horizonDays: number): string {
  const shorts = rows.filter((r) => r.firstShortDay)
  const overdue = rows.filter((r) => (r.overdueOrdered ?? 0) > 0).length
  const negatives = rows.filter((r) => r.negativeStock).length
  const overdueTail = overdue > 0 ? ` · ${overdue} vật tư có hàng đặt quá hạn nhập` : ''
  const negativeTail = negatives > 0 ? ` · ${negatives} dòng ${NEGATIVE_STOCK_TEXT.toLowerCase()}` : ''
  if (shorts.length === 0) {
    return `Không có vật tư nào thiếu trong ${horizonDays} ngày tới.${overdue > 0 ? ` ${overdue} vật tư có hàng đặt quá hạn nhập.` : ''}${negatives > 0 ? ` ${negatives} dòng ${NEGATIVE_STOCK_TEXT.toLowerCase()}.` : ''}`
  }
  const earliest = shorts.map((r) => r.firstShortDay as string).sort()[0]
  return `${shorts.length} vật tư sẽ thiếu trong ${horizonDays} ngày tới · sớm nhất ${fmtDayMonth(earliest)}${overdueTail}${negativeTail}`
}

export const NEGATIVE_STOCK_TEXT = 'Tồn chung âm — kho đếm lại'

/** Dòng tồn chung (chốt / pat hoặc sắt phi / la tấm theo xưởng). */
export const isPoolRow = (r: Pick<MaterialShortageRow, 'pool'>): boolean => r.pool === 'TON_CHUNG_RA' || r.pool === 'TON_CHUNG_VAO'

/** Dòng phụ của dòng tồn chung: tên xưởng + đơn vị (kg / cái / tấm); rỗng với dòng theo lệnh. */
export function poolSubline(r: Pick<MaterialShortageRow, 'pool' | 'warehouseName' | 'unit'>): string {
  if (!isPoolRow(r)) return ''
  return ['Tồn chung', r.warehouseName ?? '', r.unit ? `tính theo ${r.unit}` : ''].filter(Boolean).join(' · ')
}

/** Chữ cảnh báo đỏ của dòng tồn chung âm; rỗng nếu không âm. */
export const negativeStockNote = (r: Pick<MaterialShortageRow, 'negativeStock'>): string => (r.negativeStock ? NEGATIVE_STOCK_TEXT : '')

/** Dữ liệu chỉ dùng khi đúng số ngày đang chọn (useFetch giữ data cũ khi đổi lựa chọn). */
export const isFreshFor = (data: MaterialsShortageResponse | null, horizonDays: number): data is MaterialsShortageResponse =>
  !!data && data.horizonDays === horizonDays

/** Dòng phụ "X quá hạn nhập" khi có hàng đặt quá hạn; rỗng nếu không. */
export function overdueText(r: Pick<MaterialShortageRow, 'overdueOrdered' | 'unit'>): string {
  return (r.overdueOrdered ?? 0) > 0 ? `${qtyWithUnit(r.overdueOrdered, r.unit)} quá hạn nhập` : ''
}

/** "6.000 mm" */
export const stockLengthText = (mm: number | null): string => (mm ? `${mm.toLocaleString('vi-VN')} mm` : '')

/** Dòng phụ dưới tên vật tư: chiều dài cây · quy cách. */
export function materialSubline(r: Pick<MaterialShortageRow, 'stockLengthMm' | 'spec'>): string {
  return [stockLengthText(r.stockLengthMm), r.spec ?? ''].filter(Boolean).join(' · ')
}

/** Số kèm đơn vị: "1.250,5 kg". */
export const qtyWithUnit = (n: number, unit: string): string => `${fmtQty(n)} ${unit}`.trim()

/** Số thiếu của DÒNG TỔNG theo vật tư: vật tư đếm (`roundUp`) làm tròn lên "1.054 Cái"; còn lại giữ lẻ như cũ. Dòng theo lệnh vẫn dùng qtyWithUnit. */
export const shortQtyText = (r: Pick<MaterialShortageRow, 'shortQty' | 'unit' | 'roundUp'>): string =>
  r.roundUp ? `${fmtQtyDisplay(r.shortQty, true)} ${r.unit}`.trim() : qtyWithUnit(r.shortQty, r.unit)
