// Lọc danh sách SKU ở 2 màn định mức (mảnh / chi tiết) theo trạng thái - 15/12/2026, từ khi danh sách hiện cả SKU đã
// duyệt (để "Mở lại để sửa") thì cần lọc cho dễ tìm. Trạng thái lấy từ manhBomStatus / bomStatus của từng màn.

export type QuotaRowStatus = 'approved' | 'pending' | 'rejected' | 'canInput'
export type QuotaListFilter = 'all' | 'todo' | 'pending' | 'approved'

export const QUOTA_LIST_FILTERS: { key: QuotaListFilter; label: string; color?: string; bg?: string }[] = [
  { key: 'all', label: 'Tất cả' },
  // Chờ nhập + bị từ chối + đang sửa lại mã đã duyệt (nhánh mở lại có review REJECTED) - đều là việc của người nhập.
  { key: 'todo', label: 'Cần nhập / sửa', color: 'var(--fg-3949ab)', bg: 'var(--bg-eef2ff)' },
  { key: 'pending', label: 'Chờ duyệt', color: 'var(--fg-e65100)', bg: 'var(--bg-fff3e0)' },
  { key: 'approved', label: 'Đã duyệt', color: 'var(--fg-2e7d32)', bg: 'var(--bg-e8f5e9)' },
]

export function matchQuotaFilter(status: QuotaRowStatus, filter: QuotaListFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'todo') return status === 'canInput' || status === 'rejected'
  return status === filter
}
