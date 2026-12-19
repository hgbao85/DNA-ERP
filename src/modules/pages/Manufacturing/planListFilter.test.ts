import { describe, expect, it } from 'vitest'
import {
  countPlanFilters,
  matchesPlanFilter,
  planFilterOptions,
  sortForPlanFilter,
  type PlanFilterRow,
  type PlanListFilter,
} from './planListFilter'

type Row = PlanFilterRow & { id: string }

const row = (
  id: string,
  status: string,
  counts: Partial<PlanFilterRow['floorCounts']> = {},
  over: Partial<PlanFilterRow> = {},
): Row => ({
  id,
  order: { status },
  overdue: false,
  floorCounts: { PENDING: 0, ACTIVE: 0, PAUSED: 0, FINISHED: 0, ...counts },
  ...over,
})

const ALL_KEYS: PlanListFilter[] = [
  'all', 'PRODUCING', 'DONE', 'WAIT_END', 'OVERDUE', 'NOT_STARTED', 'RUNNING', 'PAUSED',
]

describe('matchesPlanFilter', () => {
  it('all luôn đúng', () => {
    expect(matchesPlanFilter(row('a', 'DONE'), 'all', false)).toBe(true)
  })

  it('PRODUCING / DONE theo status', () => {
    expect(matchesPlanFilter(row('a', 'PRODUCING'), 'PRODUCING', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'DONE'), 'PRODUCING', false)).toBe(false)
    expect(matchesPlanFilter(row('a', 'DONE'), 'DONE', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING'), 'DONE', false)).toBe(false)
  })

  it('WAIT_END theo awaitingFinish', () => {
    expect(matchesPlanFilter(row('a', 'PRODUCING'), 'WAIT_END', true)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING'), 'WAIT_END', false)).toBe(false)
  })

  it('OVERDUE theo overdue', () => {
    expect(matchesPlanFilter(row('a', 'PRODUCING', {}, { overdue: true }), 'OVERDUE', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING'), 'OVERDUE', false)).toBe(false)
  })

  it('NOT_STARTED: PENDING > 0 và chưa DONE', () => {
    expect(matchesPlanFilter(row('a', 'PRODUCING', { PENDING: 1 }), 'NOT_STARTED', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING', { ACTIVE: 1 }), 'NOT_STARTED', false)).toBe(false)
  })

  it('NOT_STARTED loại lệnh DONE dù còn PENDING', () => {
    expect(matchesPlanFilter(row('a', 'DONE', { PENDING: 2 }), 'NOT_STARTED', false)).toBe(false)
  })

  it('RUNNING theo ACTIVE, PAUSED theo PAUSED', () => {
    expect(matchesPlanFilter(row('a', 'PRODUCING', { ACTIVE: 1 }), 'RUNNING', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING', { PAUSED: 1 }), 'RUNNING', false)).toBe(false)
    expect(matchesPlanFilter(row('a', 'PRODUCING', { PAUSED: 1 }), 'PAUSED', false)).toBe(true)
    expect(matchesPlanFilter(row('a', 'PRODUCING', { ACTIVE: 1 }), 'PAUSED', false)).toBe(false)
  })

  it('lệnh gộp 1 ACTIVE + 1 PENDING khớp cả RUNNING lẫn NOT_STARTED', () => {
    const p = row('a', 'PRODUCING', { ACTIVE: 1, PENDING: 1 })
    expect(matchesPlanFilter(p, 'RUNNING', false)).toBe(true)
    expect(matchesPlanFilter(p, 'NOT_STARTED', false)).toBe(true)
  })
})

describe('countPlanFilters', () => {
  it('đếm số dòng khớp từng ô, Quá hạn N khớp số mẫu', () => {
    const rows = [
      row('1', 'PRODUCING', { ACTIVE: 1, PENDING: 1 }, { overdue: true }),
      row('2', 'PRODUCING', { PAUSED: 1 }, { overdue: true }),
      row('3', 'DONE', { PENDING: 1 }),
      row('4', 'PRODUCING', { PENDING: 2 }),
    ]
    const c = countPlanFilters(rows, (p) => p.id === '4')
    expect(c.all).toBe(4)
    expect(c.PRODUCING).toBe(3)
    expect(c.DONE).toBe(1)
    expect(c.OVERDUE).toBe(2)
    expect(c.NOT_STARTED).toBe(2)
    expect(c.RUNNING).toBe(1)
    expect(c.PAUSED).toBe(1)
    expect(c.WAIT_END).toBe(1)
  })

  it('mảng rỗng thì mọi ô = 0', () => {
    const c = countPlanFilters([], () => false)
    for (const k of ALL_KEYS) expect(c[k]).toBe(0)
  })
})

describe('sortForPlanFilter', () => {
  const rows = [
    row('late', 'PRODUCING', {}, { overdue: true, deadline: '2026-12-10' }),
    row('none', 'PRODUCING', {}, { overdue: true }),
    row('old', 'PRODUCING', {}, { overdue: true, deadline: '2026-11-01' }),
    row('empty', 'PRODUCING', {}, { overdue: true, deadline: '' }),
    row('late2', 'PRODUCING', {}, { overdue: true, deadline: '2026-12-10' }),
  ]

  it('OVERDUE: deadline tăng dần, không có / rỗng xuống cuối, bằng nhau giữ thứ tự cũ', () => {
    const out = sortForPlanFilter(rows, 'OVERDUE').map((r) => r.id)
    expect(out).toEqual(['old', 'late', 'late2', 'none', 'empty'])
  })

  it('OVERDUE: không đổi mảng đầu vào, trả mảng mới', () => {
    const before = rows.map((r) => r.id)
    const out = sortForPlanFilter(rows, 'OVERDUE')
    expect(out).not.toBe(rows)
    expect(rows.map((r) => r.id)).toEqual(before)
  })

  it('ô khác giữ nguyên thứ tự', () => {
    for (const f of ALL_KEYS.filter((k) => k !== 'OVERDUE')) {
      expect(sortForPlanFilter(rows, f).map((r) => r.id)).toEqual(rows.map((r) => r.id))
    }
  })
})

describe('planFilterOptions', () => {
  const counts = (over: Partial<Record<PlanListFilter, number>> = {}) =>
    ({ all: 5, PRODUCING: 3, DONE: 1, WAIT_END: 1, OVERDUE: 2, NOT_STARTED: 2, RUNNING: 1, PAUSED: 1, ...over }) as Record<PlanListFilter, number>

  it('thứ tự key và nhãn tiếng Việt có dấu', () => {
    const opts = planFilterOptions(counts(), 'all')
    expect(opts.map((o) => [o.key, o.label])).toEqual([
      ['all', 'Tất cả'],
      ['PRODUCING', 'Đang sản xuất'],
      ['NOT_STARTED', 'Chưa bắt đầu'],
      ['RUNNING', 'Đang chạy'],
      ['PAUSED', 'Tạm dừng'],
      ['WAIT_END', 'Chờ kết thúc'],
      ['DONE', 'Hoàn thành'],
      ['OVERDUE', 'Quá hạn'],
    ])
  })

  it('PAUSED = 0 và không được chọn thì ẩn', () => {
    const keys = planFilterOptions(counts({ PAUSED: 0 }), 'all').map((o) => o.key)
    expect(keys).not.toContain('PAUSED')
  })

  it('PAUSED = 0 nhưng đang chọn thì vẫn hiện', () => {
    const keys = planFilterOptions(counts({ PAUSED: 0 }), 'PAUSED').map((o) => o.key)
    expect(keys).toContain('PAUSED')
  })

  it('OVERDUE = 0 ẩn, đang chọn thì hiện', () => {
    expect(planFilterOptions(counts({ OVERDUE: 0 }), 'all').map((o) => o.key)).not.toContain('OVERDUE')
    expect(planFilterOptions(counts({ OVERDUE: 0 }), 'OVERDUE').map((o) => o.key)).toContain('OVERDUE')
  })

  it('OVERDUE có nền đỏ chữ trắng', () => {
    const o = planFilterOptions(counts(), 'all').find((x) => x.key === 'OVERDUE')
    expect(o?.bg).toBe('var(--red)')
    expect(o?.color).toBe('#fff')
  })
})
