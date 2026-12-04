import { describe, expect, it } from 'vitest'
import type { BeKcsPhoiDaily } from '../../../../services/floor-api'
import { fmtDate, fmtPct, fmtQty, hasKcsData, isIdleDay, kcsAoa, kcsStatsFileName, pctColor, pctLevel, shortSubline } from './model'

type D = BeKcsPhoiDaily['days'][number]
const day = (o: Partial<D>): D => ({ date: '2026-12-03', checked: 10, failed: 1, short: 1, defect: 2, failPct: 20, reviews: 1, ...o })
const DATA: BeKcsPhoiDaily = {
  range: { from: '2026-12-02', to: '2026-12-03' },
  workshop: { id: 'x', name: 'Xưởng A' },
  days: [day({}), day({ date: '2026-12-02', checked: 0, failed: 0, short: 0, defect: 0, failPct: null, reviews: 0 })],
  totals: { checked: 10, failed: 1, short: 1, defect: 2, failPct: 20, reviews: 1 },
  topReasons: [{ reasonId: null, label: 'Thiếu số đoạn', qty: 1, pctOfDefect: 50 }],
  generatedAt: '2026-12-03T01:00:00.000Z',
}

describe('kcsPhoiStats model', () => {
  it('làm tròn 1 số lẻ, bỏ ,0', () => {
    expect(fmtQty(12)).toBe('12')
    expect(fmtQty(3.25)).toBe('3,3')
    expect(fmtPct(null)).toBe('—')
    expect(fmtPct(5)).toBe('5%')
  })
  it('màu theo % lỗi', () => {
    expect(pctLevel(5)).toBe('red')
    expect(pctLevel(2)).toBe('amber')
    expect(pctLevel(1.9)).toBe('none')
    expect(pctLevel(null)).toBe('none')
    expect(pctColor(7)).toBe('var(--red)')
    expect(pctColor(0)).toBeUndefined()
  })
  it('ngày dd/MM/yyyy', () => {
    expect(fmtDate('2026-12-03')).toBe('03/12/2026')
    expect(fmtDate('abc')).toBe('abc')
  })
  it('ngày không chấm và có dữ liệu hay không', () => {
    expect(isIdleDay(DATA.days[1])).toBe(true)
    expect(isIdleDay(DATA.days[0])).toBe(false)
    expect(hasKcsData(DATA)).toBe(true)
    expect(hasKcsData({ totals: { ...DATA.totals, checked: 0, reviews: 0 }, days: [DATA.days[1]] })).toBe(false)
  })
  it('dòng phụ thiếu', () => {
    expect(shortSubline(0)).toBe('')
    expect(shortSubline(2)).toBe('trong đó thiếu 2')
  })
  it('dòng Excel: tiêu đề, ngày, tổng, lý do', () => {
    const rows = kcsAoa(DATA)
    expect(rows[0]).toEqual(['Ngày', 'Đã chấm', 'Lỗi', 'Thiếu', 'Tổng lỗi', '% lỗi'])
    expect(rows[1]).toEqual(['03/12/2026', 10, 1, 1, 2, 20])
    expect(rows[2]).toEqual(['02/12/2026', 0, 0, 0, 0, ''])
    expect(rows[3]).toEqual(['Tổng', 10, 1, 1, 2, 20])
    expect(rows[6]).toEqual(['Thiếu số đoạn', 1, 50])
  })
  it('tên file', () => {
    expect(kcsStatsFileName('Xưởng A', '2026-11-20', '2026-12-03')).toBe('loi-kcs-phoi_X-ng-A_2026-11-20_2026-12-03.xlsx')
    expect(kcsStatsFileName(null, 'a', 'b')).toBe('loi-kcs-phoi_xuong_a_b.xlsx')
  })
})
