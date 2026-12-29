/**
 * Đọc file Excel lệnh cắt (LENH_CAT…) thành lưới chữ gửi BE. Khác file Kế hoạch SX: KHÔNG cắt bớt lặng lẽ - mất dòng / cột là mất kiểu cắt,
 * nên file vượt giới hạn thì báo lỗi, không nhận.
 */
import type * as XlsxNs from 'xlsx'
import { CUT_IMPORT_MAX_COLS } from '../../../services/cut-import-api'
import { readWorkbookGrid } from '../ProductionPlan/planFileReader'

/** Khớp BE (cut-import.types.ts). */
export const CUT_IMPORT_MAX_ROWS = 500
export const CUT_IMPORT_MAX_CELL = 500

export function readCutWorkbook(XLSX: typeof XlsxNs, data: ArrayBuffer, fileName: string): { name: string; rows: string[][] }[] {
  let grid: ReturnType<typeof readWorkbookGrid>
  try {
    grid = readWorkbookGrid(XLSX, data, { maxCols: CUT_IMPORT_MAX_COLS, maxRows: CUT_IMPORT_MAX_ROWS, maxCell: CUT_IMPORT_MAX_CELL, rowsPerSheet: true })
  } catch {
    throw new Error(`${fileName}: không mở được file. Xuất lại file từ tool rồi thử lại.`)
  }
  if (grid.overRows) throw new Error(`${fileName}: có sheet dài quá ${CUT_IMPORT_MAX_ROWS} dòng, không nhận được.`)
  if (grid.overCols || grid.sheets.some((s) => s.rows.some((r) => r.length > CUT_IMPORT_MAX_COLS))) {
    throw new Error(`${fileName}: có sheet rộng quá ${CUT_IMPORT_MAX_COLS} cột, không nhận được.`)
  }
  if (grid.overCell) throw new Error(`${fileName}: có ô dài quá ${CUT_IMPORT_MAX_CELL} ký tự, không nhận được.`)
  return grid.sheets
}
