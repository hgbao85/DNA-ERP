export interface AdminReadOnlyFilterDef<T> {
  key: string
  label: string
  color?: string
  bg?: string
  predicate: (row: T) => boolean
  /** Việc cần làm lúc có lúc không: không có dòng nào thì ẩn nút lọc (đang chọn thì vẫn giữ). */
  hideWhenEmpty?: boolean
}

export function visibleFilters<T>(filters: AdminReadOnlyFilterDef<T>[], items: T[], active: string): AdminReadOnlyFilterDef<T>[] {
  return filters.filter((f) => !f.hideWhenEmpty || f.key === active || items.some(f.predicate))
}
