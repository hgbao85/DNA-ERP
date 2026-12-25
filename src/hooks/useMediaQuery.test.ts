import { describe, expect, it, vi } from 'vitest'
import { BREAKPOINT_COMPACT, BREAKPOINT_MOBILE, maxWidthQuery, readMaxWidth } from './useMediaQuery'

// Rà màn 23/12: trên điện thoại mọi lần mở app gọi API 2 lần vì lần vẽ đầu luôn "không hẹp" (bố cục máy tính) rồi khung
// AppShell đổi sang cây điện thoại, màn con dựng lại. Hook phải đọc được khổ thật ngay lần vẽ đầu ở trình duyệt.
const fakeWin = (matchesBelow: number) => ({
  matchMedia: vi.fn((q: string) => {
    const px = Number(/max-width: ([\d.]+)px/.exec(q)?.[1])
    return { matches: matchesBelow <= px } as MediaQueryList
  }),
})

describe('readMaxWidth - đọc khổ màn ngay, không chờ effect', () => {
  it('điện thoại 375 px: hẹp hơn mốc điện thoại và mốc thu gọn', () => {
    const w = fakeWin(375)
    expect(readMaxWidth(BREAKPOINT_MOBILE, w)).toBe(true)
    expect(readMaxWidth(BREAKPOINT_COMPACT, w)).toBe(true)
  })

  it('máy tính 1366 px: không hẹp', () => {
    const w = fakeWin(1366)
    expect(readMaxWidth(BREAKPOINT_MOBILE, w)).toBe(false)
    expect(readMaxWidth(BREAKPOINT_COMPACT, w)).toBe(false)
  })

  it('đúng mốc 900 px không tính là hẹp (truy vấn trừ 0,02 px)', () => {
    expect(maxWidthQuery(900)).toBe('(max-width: 899.98px)')
    expect(readMaxWidth(900, fakeWin(900))).toBe(false)
  })

  it('ngoài trình duyệt (dựng HTML sẵn, test) hoặc không có matchMedia: false như bố cục máy tính cũ', () => {
    expect(readMaxWidth(BREAKPOINT_MOBILE, undefined)).toBe(false)
    expect(readMaxWidth(BREAKPOINT_MOBILE, {} as Pick<Window, 'matchMedia'>)).toBe(false)
  })
})
