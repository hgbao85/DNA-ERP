/**
 * Lệnh bị ẩn vì thuộc kho thành phẩm khác (Quản lý báo 05/12/2026): tài khoản giữ nhiều kho TP đang chọn
 * Kho TP 1 thì màn Nhập đan / Chuyền kiểm / Đóng gói chỉ ghi "Không có lệnh nào" - thủ kho dễ tưởng
 * điểm đan chưa trả hàng. Đếm số lệnh (PI) theo từng kho khác để màn ghi rõ.
 */
export interface OtherWarehouseRow {
  productionInvoiceId: string | null | undefined
  warehouseCode: string | null | undefined
}

export interface OtherWarehouseCount {
  warehouseCode: string
  lenhCount: number
}

export function countOtherWarehouseLenh(rows: OtherWarehouseRow[], scope: string | null | undefined): OtherWarehouseCount[] {
  if (!scope) return []
  const byCode = new Map<string, Set<string>>()
  for (const r of rows) {
    const wc = r.warehouseCode
    if (!wc || wc === scope || !r.productionInvoiceId) continue
    let set = byCode.get(wc)
    if (!set) byCode.set(wc, (set = new Set()))
    set.add(r.productionInvoiceId)
  }
  return [...byCode.entries()]
    .map(([warehouseCode, s]) => ({ warehouseCode, lenhCount: s.size }))
    .sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode))
}
