import { describe, expect, it } from 'vitest'
import { deadlineKind, deadlineTone, fmtDay } from './deadlineTone'

// 11/12/2026 10:00 giờ Việt Nam
const NOW = new Date('2026-12-11T03:00:00Z')

describe('deadlineKind', () => {
  it('không có hạn', () => {
    expect(deadlineKind(undefined, NOW)).toBe('none')
    expect(deadlineKind(null, NOW)).toBe('none')
    expect(deadlineKind('', NOW)).toBe('none')
  })
  it('đã qua hạn', () => {
    expect(deadlineKind('2026-12-06T00:00:00Z', NOW)).toBe('late')
  })
  it('hôm nay (theo giờ Việt Nam)', () => {
    expect(deadlineKind('2026-12-11T00:00:00Z', NOW)).toBe('today')
    // 16:30 UTC ngày 10 = 23:30 ngày 10 giờ VN -> đã qua
    expect(deadlineKind('2026-12-10T16:30:00Z', NOW)).toBe('late')
    // 17:30 UTC ngày 10 = 00:30 ngày 11 giờ VN -> hôm nay
    expect(deadlineKind('2026-12-10T17:30:00Z', NOW)).toBe('today')
  })
  it('còn hạn', () => {
    expect(deadlineKind('2026-12-20T00:00:00Z', NOW)).toBe('future')
    expect(deadlineKind('2027-02-10T00:00:00Z', NOW)).toBe('future')
  })
})

describe('deadlineTone', () => {
  it('đỏ khi quá hạn, vàng khi hôm nay, chữ thường khi còn hạn', () => {
    expect(deadlineTone('2026-12-06T00:00:00Z', NOW).color).toBe('var(--fg-dc2626)')
    expect(deadlineTone('2026-12-11T00:00:00Z', NOW).color).toBe('var(--amber)')
    expect(deadlineTone('2026-12-20T00:00:00Z', NOW).color).toBe('var(--text)')
    expect(deadlineTone(undefined, NOW).color).toBe('var(--text3)')
  })
})

describe('fmtDay', () => {
  it('dd/mm/yyyy có số 0 đầu', () => {
    expect(fmtDay('2026-12-06T00:00:00Z')).toBe('06/12/2026')
    expect(fmtDay('2027-02-10T00:00:00Z')).toBe('10/02/2027')
  })
})
