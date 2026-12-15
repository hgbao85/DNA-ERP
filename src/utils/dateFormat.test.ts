import { describe, it, expect } from 'vitest'
import { fmtDate, fmtDateTime, fmtDateTimeShort } from './dateFormat'

describe('dateFormat', () => {
  it('rỗng / sai -> —', () => {
    for (const v of [null, undefined, '', 'abc', new Date('x')]) {
      expect(fmtDate(v)).toBe('—')
      expect(fmtDateTime(v)).toBe('—')
      expect(fmtDateTimeShort(v)).toBe('—')
    }
  })
  it('đệm số 0', () => {
    const d = new Date(2026, 0, 5, 3, 7)
    expect(fmtDate(d)).toBe('05/01/2026')
    expect(fmtDateTime(d)).toBe('05/01/2026 03:07')
  })
  it('cùng năm bỏ năm', () => {
    const now = new Date(2026, 11, 14, 9, 0)
    expect(fmtDateTimeShort(new Date(2026, 10, 28, 18, 30), now)).toBe('28/11 18:30')
    expect(fmtDateTimeShort(new Date(2026, 0, 2, 4, 5), now)).toBe('02/01 04:05')
  })
  it('khác năm ghi đủ', () => {
    const now = new Date(2026, 11, 14)
    expect(fmtDateTimeShort(new Date(2027, 0, 29, 8, 34), now)).toBe('29/01/2027 08:34')
  })
  it('nhận chuỗi ISO', () => {
    const iso = new Date(2026, 5, 9, 14, 3).toISOString()
    expect(fmtDateTime(iso)).toBe('09/06/2026 14:03')
  })
})
