// Chọn SKU gửi lên nút "Tạo lại" / "Đóng nốt dòng mua" của màn Lệnh sản xuất (26/12/2026).
export interface RetryItem {
  id: string
  productionOrderId?: string | null
  cancelledAt?: string | null
  prodApproval?: { status?: string | null } | null
}

/**
 * Lệnh đã huỷ: SKU nào cũng được (BE chỉ cần biết lệnh). Lệnh thường: ưu tiên SKU đã duyệt CHƯA có lệnh sản xuất (không thì
 * không nút nào tạo được lệnh cho SKU đó); không có mới lấy SKU đã có lệnh. SKU đã huỷ không được tạo lệnh mới.
 */
export function pickRetryItem<T extends RetryItem>(status: string, items: readonly T[]): T | undefined {
  if (status === 'CANCELLED') return items[0]
  const approved = items.filter(it => it.prodApproval?.status === 'APPROVED')
  return approved.find(it => !it.productionOrderId && !it.cancelledAt)
    ?? approved.find(it => it.productionOrderId && !it.cancelledAt)
    ?? approved.find(it => it.productionOrderId)
}
