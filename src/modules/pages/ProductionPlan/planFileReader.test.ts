import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { PLAN_FILE_MAX_CELL, readPlanWorkbook } from './planFileReader'

/** Dựng file .xlsx thật rồi đọc lại như khi KHSX chọn file. */
function workbook(sheets: Record<string, unknown[][]>, patch?: (ws: XLSX.WorkSheet) => void): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  for (const [name, aoa] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    patch?.(ws)
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
}

describe('readPlanWorkbook', () => {
  it('mọi sheet, dòng 1 = rows[0], chữ giữ nguyên, số thành chữ, bỏ ô trống cuối dòng', () => {
    const data = workbook({
      'T12-2026': [['BẢN CHỐT'], ['Lệnh', 'Số bộ / lệnh', 'Đóng gói', ''], ['GP-214', 885, '11/01+17/01']],
      'T01-2027': [['Lệnh'], ['MY-383']],
    })
    const input = readPlanWorkbook(XLSX, data, 'KE_HOACH.xlsx')
    expect(input.fileName).toBe('KE_HOACH.xlsx')
    expect(input.sheets.map((s) => s.name)).toEqual(['T12-2026', 'T01-2027'])
    expect(input.sheets[0].rows).toEqual([
      ['BẢN CHỐT'],
      ['Lệnh', 'Số bộ / lệnh', 'Đóng gói'],
      ['GP-214', '885', '11/01+17/01'],
    ])
  })

  it('ô ngày thật của Excel → dd/mm/yyyy (đọc từ số serial, không lệch ngày theo múi giờ)', () => {
    // 46006 = 15/12/2025 theo cách đếm của Excel; 46388 = 01/01/2027
    const data = workbook({ 'T12-2026': [['Lệnh', 'Đóng gói', 'Hạn giao'], ['GP-1', 46006, 46388]] }, (ws) => {
      ws.B2.z = 'dd/mm/yyyy'
      ws.C2.z = 'm/d/yy'
    })
    const [sheet] = readPlanWorkbook(XLSX, data, 'a.xlsx').sheets
    expect(sheet.rows[1]).toEqual(['GP-1', '15/12/2025', '01/01/2027'])
  })

  it('ô quá dài bị cắt bớt', () => {
    const long = 'x'.repeat(PLAN_FILE_MAX_CELL + 50)
    const data = workbook({ S: [['Lệnh', 'Ghi chú'], ['GP-1', long]] })
    expect(readPlanWorkbook(XLSX, data, 'a.xlsx').sheets[0].rows[1][1]).toHaveLength(PLAN_FILE_MAX_CELL)
  })
})
