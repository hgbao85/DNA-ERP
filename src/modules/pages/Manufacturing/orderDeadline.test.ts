import { describe, expect, it } from 'vitest'
import { earliestOpenDeadline, isDeliveryOverdue, vnDayKey } from './orderDeadline'

// 02/12/2026 16:30 giờ VN = 09:30 UTC
const NOW = new Date('2026-12-02T09:30:00Z')

describe('vnDayKey (02/12)', () => {
  it('00:00 giờ VN lưu dạng 17:00 UTC hôm trước vẫn ra đúng ngày', () => expect(vnDayKey(new Date('2026-12-01T17:00:00Z'))).toBe('2026-12-02'))
  it('00:00 UTC ra cùng ngày', () => expect(vnDayKey(new Date('2026-12-31T00:00:00Z'))).toBe('2026-12-31'))
  it('23:30 UTC đã sang ngày hôm sau ở VN', () => expect(vnDayKey(new Date('2026-12-01T23:30:00Z'))).toBe('2026-12-02'))
})

describe('isDeliveryOverdue (02/12: khớp Bảng mốc)', () => {
  it('đúng ngày hạn (lưu 00:00 giờ VN) chưa quá hạn', () => expect(isDeliveryOverdue('2026-12-01T17:00:00.000Z', false, NOW)).toBe(false))
  it('đúng ngày hạn (lưu 00:00 UTC) chưa quá hạn', () => expect(isDeliveryOverdue('2026-12-02T00:00:00.000Z', false, NOW)).toBe(false))
  it('hạn hôm qua thì quá hạn', () => expect(isDeliveryOverdue('2026-12-01T00:00:00.000Z', false, NOW)).toBe(true))
  it('hạn hôm qua nhưng đã giao (hoàn thành hoặc đóng gói đủ) thì không', () => expect(isDeliveryOverdue('2026-12-01T00:00:00.000Z', true, NOW)).toBe(false))
  it('hạn ngày mai thì không', () => expect(isDeliveryOverdue('2026-12-03T00:00:00.000Z', false, NOW)).toBe(false))
  it('không có hạn / hạn hỏng thì không', () => {
    expect(isDeliveryOverdue(undefined, false, NOW)).toBe(false)
    expect(isDeliveryOverdue('abc', false, NOW)).toBe(false)
  })
})

describe('earliestOpenDeadline (02/12)', () => {
  it('bỏ SKU đã giao khi còn SKU phải giao', () => {
    expect(earliestOpenDeadline([
      { deadline: '2026-11-20T00:00:00.000Z', delivered: true },
      { deadline: '2026-12-10T00:00:00.000Z', delivered: false },
      { deadline: '2026-12-05T00:00:00.000Z', delivered: false },
    ])).toBe('2026-12-05T00:00:00.000Z')
  })
  it('mọi SKU đã giao thì lấy sớm nhất của tất cả', () => {
    expect(earliestOpenDeadline([
      { deadline: '2026-12-10T00:00:00.000Z', delivered: true },
      { deadline: '2026-11-20T00:00:00.000Z', delivered: true },
    ])).toBe('2026-11-20T00:00:00.000Z')
  })
  it('so theo thời điểm, không theo chuỗi (2 kiểu lưu khác nhau)', () => {
    expect(earliestOpenDeadline([
      { deadline: '2026-12-05T00:00:00.000Z', delivered: false },
      { deadline: '2026-12-04T17:00:00.000Z', delivered: false },
    ])).toBe('2026-12-04T17:00:00.000Z')
  })
  it('không SKU nào có hạn thì undefined', () => expect(earliestOpenDeadline([{ deadline: undefined, delivered: false }])).toBeUndefined())
  it('còn SKU phải giao nhưng chưa đặt hạn thì "—", không lùi về hạn của SKU đã giao (QA 03/12)', () => {
    expect(earliestOpenDeadline([
      { deadline: '2026-11-25T00:00:00.000Z', delivered: true },
      { deadline: undefined, delivered: false },
    ])).toBeUndefined()
  })
})
