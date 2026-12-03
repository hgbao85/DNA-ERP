import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import type { DailyBoardView, DailyGroupView, DailyRowView } from './stageDailyModel'
import { buildDailyWorkbook, DAILY_SHEET, dailyFileName } from './stageDailyExport'

const row = (over: Partial<DailyRowView>): DailyRowView => ({
  key: 'k', name: 'Dòng', sub: '', required: 10, cells: [{ morning: 4, afternoon: 0 }, { morning: 0, afternoon: 3 }], total: 7,
  remaining: 3, counted: 7, percent: 70, outOfPlan: false, ...over,
})
const group: DailyGroupView = {
  id: 'step:CAT', title: 'Cắt',
  rows: [row({ name: 'Sắt hộp · 590,5 mm', sub: 'HOP' }), row({ key: 'x', name: 'Sắt lạ · 300 mm', required: null, remaining: null, percent: null, outOfPlan: true, total: 7 })],
  totals: row({ key: 'total', name: 'TỔNG', required: 10, total: 14, remaining: 3 }),
}
const board: DailyBoardView = { days: ['2026-12-01', '2026-12-02'], groups: [group], hasReports: true }

describe('stageDailyExport', () => {
  const wb = buildDailyWorkbook(XLSX, { lenhCode: 'GP-200', stageLabel: 'Phôi', exportedOn: '02/12/2026', board })
  const back = XLSX.read(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), { type: 'array' })
  const t = XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[DAILY_SHEET], { header: 1 })

  it('1 sheet, tên hợp lệ với Excel', () => {
    expect(back.SheetNames).toEqual([DAILY_SHEET])
    expect(DAILY_SHEET.length).toBeLessThanOrEqual(31)
    expect(DAILY_SHEET).not.toMatch(/[:\\/?*[\]]/)
  })

  it('3 dòng đầu: Lệnh / Tổ / Ngày xuất', () => {
    expect(t[0]).toEqual(['Lệnh', 'GP-200'])
    expect(t[1]).toEqual(['Tổ', 'Phôi'])
    expect(t[2]).toEqual(['Ngày xuất', '02/12/2026'])
  })

  it('tiêu đề có ngày dd/MM Sáng / Chiều rồi Tổng báo, Còn thiếu, %', () => {
    const head = t.find((r) => r[0] === 'Tên')
    expect(head).toEqual(['Tên', 'Cần', '01/12 Sáng', '01/12 Chiều', '02/12 Sáng', '02/12 Chiều', 'Tổng báo', 'Còn thiếu', '%'])
  })

  it('dòng số liệu: ô 0 để trống, dòng ngoài định mức ghi "—", có dòng TỔNG của nhóm', () => {
    const i = t.findIndex((r) => r[0] === 'Cắt')
    expect(t[i + 1]).toEqual(['Sắt hộp · 590,5 mm (HOP)', 10, 4, '', '', 3, 7, 3, 70])
    expect(t[i + 2]).toEqual(['Sắt lạ · 300 mm', '—', 4, '', '', 3, 7, '—', '—'])
    expect(t[i + 3]).toEqual(['TỔNG Cắt', 10, 4, '', '', 3, 14, 3, 70])
  })

  it('có câu chú thích nói rõ 2 nghĩa của số', () => {
    const last = t[t.length - 1]
    expect(String(last[0])).toContain('Còn thiếu và % đã trừ lỗi KCS')
  })

  it('tên file không dấu: tien-do-<mã lệnh>-<tổ>-<yyyymmdd>.xlsx', () => {
    expect(dailyFileName('GP-200', 'Phôi', '2026-12-02')).toBe('tien-do-GP-200-phoi-20261202.xlsx')
    expect(dailyFileName('GP-200 + GP-201', 'Sơn', '2026-12-02')).toBe('tien-do-GP-200-GP-201-son-20261202.xlsx')
  })
})
