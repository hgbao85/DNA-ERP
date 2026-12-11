import type { CSSProperties } from 'react'

/** Ngày theo giờ Việt Nam dạng yyyy-MM-dd (so sánh chữ được). */
export const vnDay = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

export type DeadlineKind = 'none' | 'late' | 'today' | 'future'

/** Hạn so với hôm nay (giờ Việt Nam): đã qua / hôm nay / còn hạn / không có hạn. `now` để test. */
export function deadlineKind(iso?: string | null, now: Date = new Date()): DeadlineKind {
  if (!iso) return 'none'
  const due = vnDay(new Date(iso))
  const today = vnDay(now)
  if (due < today) return 'late'
  if (due === today) return 'today'
  return 'future'
}

/**
 * Màu cột Hạn giao: đã qua = đỏ, hôm nay = vàng, còn hạn = chữ thường - phân biệt như tin sáng "trễ N ngày" / "hôm nay"
 * (test thật 2026-10-29: trước đây mọi hạn đều tô đỏ).
 */
export function deadlineTone(iso?: string | null, now: Date = new Date()): CSSProperties {
  switch (deadlineKind(iso, now)) {
    case 'none': return { color: 'var(--text3)', fontWeight: 400 }
    case 'late': return { color: 'var(--fg-dc2626)', fontWeight: 600 }
    case 'today': return { color: 'var(--amber)', fontWeight: 600 }
    default: return { color: 'var(--text)', fontWeight: 600 }
  }
}

/** Ngày hạn dạng dd/MM/yyyy (có số 0 đầu, theo giờ Việt Nam) - cùng kiểu ở mọi màn Mua hàng. */
export function fmtDay(iso: string): string {
  const [y, m, d] = vnDay(new Date(iso)).split('-')
  return `${d}/${m}/${y}`
}
