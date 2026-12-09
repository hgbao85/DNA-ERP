import { describe, expect, it } from 'vitest'
import type { BeMyFgOutputRow } from '../../../../services/floor-api'
import {
  changePasswordError, defaultFgRange, fgDayTotal, fgPresetRange, fgQtyText, fgRangeError, fgRowTitle, fgTotalFor, groupFgRowsByDay,
  rangeDays, toDayKey,
} from './myFgOutputModel'

const row = (o: Partial<BeMyFgOutputRow> = {}): BeMyFgOutputRow => ({
  kind: 'TRANSFER_CHECK', at: '2026-12-09T08:00:00', piCode: 'PI-1', sku: 'SKU-A', pieceName: 'Chân', qty: 5, enteredByName: 'Thủ kho', ...o,
})

describe('khoảng ngày', () => {
  it('mặc định 7 ngày gồm hôm nay', () => {
    const r = defaultFgRange(new Date(2026, 11, 9))
    expect(r).toEqual({ from: '2026-12-03', to: '2026-12-09' })
    expect(rangeDays(r.from, r.to)).toBe(7)
  })
  it('tháng này / tháng trước', () => {
    const now = new Date(2026, 11, 9)
    expect(fgPresetRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-09' })
    expect(fgPresetRange('lastMonth', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })
  it('chặn khoảng quá 62 ngày, ngày ngược, ngày sai', () => {
    expect(fgRangeError('2026-10-01', '2026-12-05')).toBe('Chỉ xem tối đa 62 ngày')
    expect(fgRangeError('2026-10-01', '2026-11-30')).toBeNull() // đúng 61 ngày
    expect(fgRangeError('2026-12-05', '2026-12-01')).toMatch(/trước hoặc bằng/)
    expect(fgRangeError('', '2026-12-01')).toBe('Chọn ngày bắt đầu')
    expect(fgRangeError('2026-02-30', '2026-12-01')).toBe('Chọn ngày bắt đầu')
    expect(fgRangeError('2026-12-01', '2026-12-01')).toBeNull()
  })
  it('đúng 62 ngày được, 63 ngày không', () => {
    expect(fgRangeError('2026-10-01', '2026-12-01')).toBeNull()
    expect(rangeDays('2026-10-01', '2026-12-01')).toBe(62)
    expect(fgRangeError('2026-10-01', '2026-12-02')).toBe('Chỉ xem tối đa 62 ngày')
  })
  it('toDayKey theo giờ máy', () => {
    expect(toDayKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('hiển thị', () => {
  it('số theo loại', () => {
    expect(fgQtyText({ kind: 'TRANSFER_CHECK', qty: 12 })).toBe('12 mảnh')
    expect(fgQtyText({ kind: 'PACKAGING', qty: 3 })).toBe('3 thùng')
  })
  it('tổng của tổ mình, chưa có thì 0', () => {
    const totals = [{ kind: 'TRANSFER_CHECK' as const, unit: 'mảnh' as const, qty: 7 }, { kind: 'PACKAGING' as const, unit: 'thùng' as const, qty: 0 }]
    expect(fgTotalFor(totals, 'TRANSFER_CHECK')).toBe('7 mảnh')
    expect(fgTotalFor(totals, 'PACKAGING')).toBe('0 thùng')
    expect(fgTotalFor(undefined, 'PACKAGING')).toBe('0 thùng')
  })
  it('tiêu đề dòng bỏ phần trống', () => {
    expect(fgRowTitle(row())).toBe('PI-1 · SKU-A · Chân')
    expect(fgRowTitle(row({ piCode: null, pieceName: null }))).toBe('SKU-A')
  })
  it('gom theo ngày, giữ thứ tự, cộng theo loại', () => {
    const g = groupFgRowsByDay([row({ at: '2026-12-09T10:00:00', qty: 2 }), row({ at: '2026-12-09T08:00:00', qty: 3 }), row({ at: '2026-12-08T09:00:00', qty: 4 })])
    expect(g.map(([k]) => k)).toEqual(['2026-12-09', '2026-12-08'])
    expect(fgDayTotal(g[0][1])).toBe('5 mảnh')
  })
})

describe('đổi mật khẩu', () => {
  it('kiểm từng điều kiện', () => {
    expect(changePasswordError('', 'abcdefgh', 'abcdefgh')).toBe('Nhập mật khẩu hiện tại')
    expect(changePasswordError('old123', 'abc', 'abc')).toMatch(/tối thiểu 8/)
    expect(changePasswordError('old123', 'abcdefgh', 'abcdefgx')).toMatch(/chưa giống/)
    expect(changePasswordError('abcdefgh', 'abcdefgh', 'abcdefgh')).toMatch(/khác/)
    expect(changePasswordError('old123', 'abcdefgh', 'abcdefgh')).toBeNull()
  })
})
