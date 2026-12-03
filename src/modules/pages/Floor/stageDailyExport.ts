/**
 * Dựng file Excel "Tiến độ theo ngày" (02/12/2026) - cùng bảng như trên màn. Nhận module `xlsx` làm tham số để màn hình chỉ
 * nạp thư viện (khá nặng) khi người dùng bấm "Xuất Excel", còn test dùng thẳng thư viện để đọc lại file đã dựng.
 */
import type * as XlsxNs from 'xlsx'
import { dayLabel, type DailyBoardView, type DailyRowView } from './stageDailyModel'
import { slugName } from './floorStats'

type Xlsx = typeof XlsxNs
type Cell = string | number

export interface DailyExportInput {
  /** Mã lệnh hiển thị (vd "GP-200"). */
  lenhCode: string
  /** "Phôi" / "Hàn" / "Sơn". */
  stageLabel: string
  /** Ngày xuất, dd/MM/yyyy. */
  exportedOn: string
  board: DailyBoardView
}

export const DAILY_SHEET = 'Tiến độ theo ngày'

const blankZero = (n: number): Cell => (n > 0 ? n : '')

function rowAoa(r: DailyRowView, name: string): Cell[] {
  const cells: Cell[] = []
  for (const c of r.cells) cells.push(blankZero(c.morning), blankZero(c.afternoon))
  return [
    name,
    r.required === null ? '—' : r.required,
    ...cells,
    r.total,
    r.remaining === null ? '—' : r.remaining,
    r.percent === null ? '—' : r.percent,
  ]
}

/** Bảng dạng mảng 2 chiều: 3 dòng đầu (Lệnh / Tổ / Ngày xuất), dòng trống, tiêu đề, rồi từng nhóm + dòng TỔNG. */
export function dailyAoa(input: DailyExportInput): Cell[][] {
  const { board } = input
  const head: Cell[] = ['Tên', 'Cần']
  for (const d of board.days) head.push(`${dayLabel(d)} Sáng`, `${dayLabel(d)} Chiều`)
  head.push('Tổng báo', 'Còn thiếu', '%')
  const aoa: Cell[][] = [['Lệnh', input.lenhCode], ['Tổ', input.stageLabel], ['Ngày xuất', input.exportedOn], [], head]
  for (const g of board.groups) {
    aoa.push([g.title])
    for (const r of g.rows) aoa.push(rowAoa(r, r.sub ? `${r.name} (${r.sub})` : r.name))
    aoa.push(rowAoa(g.totals, `TỔNG ${g.title}`))
  }
  aoa.push([])
  aoa.push(['Ô ngày là số tổ báo (gồm phần KCS chưa chấm). Còn thiếu và % đã trừ lỗi KCS nên có thể khác Tổng báo.'])
  return aoa
}

export function buildDailyWorkbook(XLSX: Xlsx, input: DailyExportInput): XlsxNs.WorkBook {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dailyAoa(input)), DAILY_SHEET)
  return wb
}

/** `tien-do-<mã lệnh>-<tổ>-<yyyymmdd>.xlsx`, không dấu. `yyyymmdd` lấy từ 'YYYY-MM-DD'. */
export function dailyFileName(lenhCode: string, stageLabel: string, today: string): string {
  const code = slugName(lenhCode) || 'lenh'
  return `tien-do-${code}-${slugName(stageLabel).toLowerCase()}-${today.replace(/-/g, '')}.xlsx`
}
