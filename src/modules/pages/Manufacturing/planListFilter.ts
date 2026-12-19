// Ô lọc danh sách lệnh ở "Tổng hợp lệnh SX" (19/12/2026): thêm ô theo tình trạng xưởng và ô Quá hạn.
// Chỉ lọc / đếm / xếp - không đổi nghĩa các ô cũ (Tất cả, Đang sản xuất, Hoàn thành, Chờ kết thúc).

export type PlanListFilter = 'all' | 'PRODUCING' | 'DONE' | 'WAIT_END' | 'OVERDUE' | 'NOT_STARTED' | 'RUNNING' | 'PAUSED'

export interface PlanFilterRow {
  order: { status: string }
  overdue: boolean
  deadline?: string
  floorCounts: { PENDING: number; ACTIVE: number; PAUSED: number; FINISHED: number }
}

const ALL_KEYS: PlanListFilter[] = ['all', 'PRODUCING', 'DONE', 'WAIT_END', 'OVERDUE', 'NOT_STARTED', 'RUNNING', 'PAUSED']

export function matchesPlanFilter(p: PlanFilterRow, f: PlanListFilter, awaitingFinish: boolean): boolean {
  switch (f) {
    case 'all': return true
    case 'PRODUCING': return p.order.status === 'PRODUCING'
    case 'DONE': return p.order.status === 'DONE'
    case 'WAIT_END': return awaitingFinish
    case 'OVERDUE': return p.overdue
    case 'NOT_STARTED': return p.order.status !== 'DONE' && p.floorCounts.PENDING > 0
    case 'RUNNING': return p.floorCounts.ACTIVE > 0
    case 'PAUSED': return p.floorCounts.PAUSED > 0
  }
}

export function countPlanFilters<T extends PlanFilterRow>(rows: T[], awaitingFinish: (p: T) => boolean): Record<PlanListFilter, number> {
  const counts = Object.fromEntries(ALL_KEYS.map(k => [k, 0])) as Record<PlanListFilter, number>
  for (const p of rows) {
    const wait = awaitingFinish(p)
    for (const k of ALL_KEYS) if (matchesPlanFilter(p, k, wait)) counts[k] += 1
  }
  return counts
}

export function sortForPlanFilter<T extends PlanFilterRow>(rows: T[], f: PlanListFilter): T[] {
  if (f !== 'OVERDUE') return rows
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const da = a.row.deadline
      const db = b.row.deadline
      if (da && db) {
        if (da < db) return -1
        if (da > db) return 1
        return a.i - b.i
      }
      if (da) return -1
      if (db) return 1
      return a.i - b.i
    })
    .map(x => x.row)
}

export function planFilterOptions(
  counts: Record<PlanListFilter, number>,
  active: PlanListFilter,
): { key: PlanListFilter; label: string; color?: string; bg?: string }[] {
  const opts: { key: PlanListFilter; label: string; color?: string; bg?: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'PRODUCING', label: 'Đang sản xuất' },
    { key: 'NOT_STARTED', label: 'Chưa bắt đầu' },
    { key: 'RUNNING', label: 'Đang chạy' },
  ]
  if (counts.PAUSED > 0 || active === 'PAUSED') opts.push({ key: 'PAUSED', label: 'Tạm dừng' })
  opts.push({ key: 'WAIT_END', label: 'Chờ kết thúc' }, { key: 'DONE', label: 'Hoàn thành' })
  if (counts.OVERDUE > 0 || active === 'OVERDUE') opts.push({ key: 'OVERDUE', label: 'Quá hạn', bg: 'var(--red)', color: '#fff' })
  return opts
}
