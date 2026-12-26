import { fmtQty } from '../../../utils/numberFormat'

/**
 * Số lượng ghi cạnh phiếu duyệt mua ở trang tệp đính kèm (26/12/2026): số ĐẶT THỰC (số lớn hơn giữa cần mua và số mua).
 * Dùng số cần mua thì dòng đã ký bị hạ nhu cầu sau đó ghi "0" dù vẫn mua và nhận đủ.
 */
export function approvalQtyText(item: { purchaseQty: number; unit: string }): string {
  return `${fmtQty(item.purchaseQty)} ${item.unit}`
}
