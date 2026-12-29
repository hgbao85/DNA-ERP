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
function cellText(XLSX: typeof XlsxNs, cell: XlsxNs.CellObject | undefined, maxCell: number, onCut: () => void): string {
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
  if (s.length <= maxCell) return s
  onCut()
  return s.slice(0, maxCell)
}

/**
 * Đọc mọi sheet thành lưới chữ; dòng 1 của sheet = `rows[0]`, bỏ ô trống cuối dòng. `maxRows` tính chung mọi sheet, `rowsPerSheet` thì
 * tính riêng từng sheet. Phần vượt giới hạn bị bỏ; `overRows` / `overCols` / `overCell` cho biết phần bỏ đó có chữ (file lệnh cắt không được mất).
 */
export function readWorkbookGrid(
  XLSX: typeof XlsxNs,
  data: ArrayBuffer,
  opts: { maxCols: number; maxRows: number; maxCell: number; rowsPerSheet?: boolean },
): { sheets: { name: string; rows: string[][] }[]; overRows: boolean; overCols: boolean; overCell: boolean } {
  const wb = XLSX.read(data, { type: 'array', cellNF: true })
  let total = 0
  let overRows = false
  let overCols = false
  let overCell = false
  const onCut = () => { overCell = true }
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name]
    const ref = ws?.['!ref']
    if (!ref) return { name, rows: [] as string[][] }
    const range = XLSX.utils.decode_range(ref)
    const rows: string[][] = []
    const lastCol = Math.min(range.e.c, range.s.c + opts.maxCols - 1)
    if (opts.rowsPerSheet) total = 0
    for (let r = 0; r <= range.e.r && total < opts.maxRows; r++, total++) {
      const row: string[] = []
      if (r >= range.s.r) {
        for (let c = 0; c <= lastCol; c++) row.push(cellText(XLSX, ws[XLSX.utils.encode_cell({ r, c })], opts.maxCell, onCut))
      }
      while (row.length > 0 && row[row.length - 1].trim() === '') row.pop()
      rows.push(row)
    }
    // Chỉ xét ô có thật (không duyệt cả vùng: định dạng có thể kéo vùng tới hàng triệu dòng).
    for (const key of Object.keys(ws)) {
      if (key.startsWith('!')) continue
      const at = XLSX.utils.decode_cell(key)
      if (at.r < rows.length && at.c <= lastCol) continue
      if (cellText(XLSX, ws[key], opts.maxCell, () => {}).trim() === '') continue
      if (at.r >= rows.length) overRows = true
      if (at.c > lastCol) overCols = true
    }
    return { name, rows }
  })
  return { sheets, overRows, overCols, overCell }
}

/** Đọc mọi sheet của file Kế hoạch SX (Câu 1.2), phần thừa cắt bỏ như BE. */
export function readPlanWorkbook(XLSX: typeof XlsxNs, data: ArrayBuffer, fileName: string): PlanFileInput {
  const { sheets } = readWorkbookGrid(XLSX, data, { maxCols: PLAN_FILE_MAX_COLS, maxRows: PLAN_FILE_MAX_ROWS, maxCell: PLAN_FILE_MAX_CELL })
  return { fileName, sheets }
}
