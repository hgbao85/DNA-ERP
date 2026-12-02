/**
 * Phần tính thuần của màn "Hàng chưa rõ PO" (lượt 6c, 02/12/2026). `qty`: số bộ Sales gõ theo dòng đơn (PO).
 */

const parse = (v: string | undefined): number => {
  const s = (v ?? '').trim()
  if (s === '') return 0
  const n = Number(s)
  return Number.isInteger(n) && n >= 0 ? n : NaN
}

/** Tổng bộ đang gán (ô gõ sai tính 0). */
export function assignTotal(qty: Record<string, string>): number {
  return Object.values(qty).reduce((s, v) => {
    const n = parse(v)
    return s + (Number.isNaN(n) ? 0 : n)
  }, 0)
}

/** Câu báo vì sao chưa gán được; null = gán được. */
export function assignProblem(
  qty: Record<string, string>,
  available: number,
  candidates: { salesOrderItemId: string; poCode: string; roomQty: number; canAssign: boolean }[],
): string | null {
  for (const [id, v] of Object.entries(qty)) {
    const n = parse(v)
    if (Number.isNaN(n)) return 'Số bộ phải là số nguyên không âm'
    if (n === 0) continue
    const c = candidates.find((x) => x.salesOrderItemId === id)
    if (!c || !c.canAssign) return 'Có PO bạn không phụ trách'
    if (n > c.roomQty) return `PO ${c.poCode} chỉ còn nhận ${c.roomQty} bộ`
  }
  const total = assignTotal(qty)
  if (total <= 0) return 'Nhập số bộ gán cho ít nhất 1 PO'
  if (total > available) return `Ô này chỉ có ${available} bộ chưa rõ PO`
  return null
}
