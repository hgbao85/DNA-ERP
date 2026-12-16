/**
 * File Kế hoạch SX của KHSX (09/12/2026): đọc file Excel quản lý ký thành lưới chữ để gửi BE (`PlanFileInput`). BE lo hết luật (tìm cột theo tên,
 * năm của ngày, tìm lệnh). FE đọc vì exceljs ở BE không mở được file này (ảnh chữ ký) - thư viện xlsx đọc được mọi kiểu file Excel.
 * Truyền module xlsx vào (nạp động ở nơi gọi) như floorStatsExport.ts - test ở planFileReader.test.ts.
 */
import type * as XlsxNs from 'xlsx'
import type { PlanFileInput } from '../../../services/deadline-changes-api'

/** Giới hạn khớp BE (plan-file.util.ts): ô dài quá cắt bớt, cột / dòng thừa bỏ. */
export const PLAN_FILE_MAX_COLS = 80
export const PLAN_FILE_MAX_ROWS = 5000
export const PLAN_FILE_MAX_CELL = 500

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Chữ của 1 ô: ô ngày thật của Excel → 'dd/mm/yyyy' (có năm, BE không phải đoán); số → số thô; chữ giữ nguyên. Ô ngày đọc từ SỐ serial +
 * định dạng ô (`cellNF`), KHÔNG dùng `cellDates`: Date của thư viện tính theo giờ máy, mốc 1899 ở múi giờ VN lệch vài phút nên ngày có thể
 * lùi 1.
 */
function cellText(XLSX: typeof XlsxNs, cell: XlsxNs.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return ''
  if (cell.t === 'e') return ''
  if (cell.t === 'n' && typeof cell.v === 'number') {
    const fmt = typeof cell.z === 'string' ? cell.z : ''
    if (fmt && XLSX.SSF.is_date(fmt)) {
      const p = XLSX.SSF.parse_date_code(cell.v)
      if (p && p.y > 1900) return `${pad(p.d)}/${pad(p.m)}/${p.y}`
    }
    return String(cell.v)
  }
  const s = String(cell.v)
  return s.length > PLAN_FILE_MAX_CELL ? s.slice(0, PLAN_FILE_MAX_CELL) : s
}

/** Đọc mọi sheet của file (Câu 1.2) thành lưới chữ; dòng 1 của sheet = `rows[0]`, bỏ ô trống cuối dòng. */
export function readPlanWorkbook(XLSX: typeof XlsxNs, data: ArrayBuffer, fileName: string): PlanFileInput {
  const wb = XLSX.read(data, { type: 'array', cellNF: true })
  let total = 0
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name]
    const ref = ws?.['!ref']
    if (!ref) return { name, rows: [] as string[][] }
    const range = XLSX.utils.decode_range(ref)
    const rows: string[][] = []
    const lastCol = Math.min(range.e.c, range.s.c + PLAN_FILE_MAX_COLS - 1)
    for (let r = 0; r <= range.e.r && total < PLAN_FILE_MAX_ROWS; r++, total++) {
      const row: string[] = []
      if (r >= range.s.r) {
        for (let c = 0; c <= lastCol; c++) row.push(cellText(XLSX, ws[XLSX.utils.encode_cell({ r, c })]))
      }
      while (row.length > 0 && row[row.length - 1].trim() === '') row.pop()
      rows.push(row)
    }
    return { name, rows }
  })
  return { fileName, sheets }
}
