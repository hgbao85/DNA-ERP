// Tính / định dạng bảng "Thay đổi so với bản đang dùng" của SKU sửa lại (18/12/2026) - hàm thuần, có test.
import type { ReopenDiffLine } from '../../../types/sku'
import { fmtQty } from '../../../utils/numberFormat'

export type DiffKind = 'add' | 'remove' | 'change'
export type DiffBranch = ReopenDiffLine['branch']

export const BRANCH_TITLE: Record<DiffBranch, string> = {
  MANH: 'Định mức mảnh',
  DETAIL: 'Định mức chi tiết',
}

/** oldQty null = dòng mới thêm; newQty null = dòng bị bỏ; còn lại = đổi số. */
export function diffKind(l: Pick<ReopenDiffLine, 'oldQty' | 'newQty'>): DiffKind {
  if (l.oldQty == null) return 'add'
  if (l.newQty == null) return 'remove'
  return 'change'
}

export const DIFF_KIND_LABEL: Record<DiffKind, string> = { add: 'Thêm', remove: 'Bỏ', change: 'Đổi số' }

/** Số kiểu Việt kèm đơn vị, số và đơn vị dính nhau (khoảng trắng không ngắt dòng). null -> "—". */
export function fmtDiffQty(qty: number | null, unit: string | null): string {
  if (qty == null) return '—'
  return fmtQty(qty, 4, unit || undefined).replace(' ', ' ')
}

export interface DiffSection {
  branch: DiffBranch
  title: string
  lines: ReopenDiffLine[]
}

/** Tách theo nhánh (mảnh trước, chi tiết sau); `only` = chỉ giữ 1 nhánh (màn định mức chỉ hiện nhánh của màn đó).
 *  Nhánh không có dòng nào thì bỏ. */
export function diffSections(lines: ReopenDiffLine[], only?: DiffBranch): DiffSection[] {
  const branches: DiffBranch[] = only ? [only] : ['MANH', 'DETAIL']
  return branches
    .map(branch => ({ branch, title: BRANCH_TITLE[branch], lines: lines.filter(l => l.branch === branch) }))
    .filter(s => s.lines.length > 0)
}

export const DIFF_EMPTY_TEXT = 'Bản sửa chưa đổi số nào so với bản đang dùng'

/** Câu khi không có dòng đổi: đang xem 1 nhánh thì nói rõ nhánh đó (nhánh kia có thể có đổi). */
export function diffEmptyText(only?: DiffBranch): string {
  return only ? `${BRANCH_TITLE[only]} của bản sửa chưa đổi số nào so với bản đang dùng` : DIFF_EMPTY_TEXT
}
