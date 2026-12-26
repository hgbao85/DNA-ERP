import { fmtQty } from '../../../utils/numberFormat'

/** Chữ phân biệt 2 dòng cùng tên vật tư trong 1 đơn đặt hàng (26/12/2026): quy cách, sắt cây thêm chiều dài cây. */
export function orderItemSpecText(it: { spec?: string | null; stockLengthMm?: number | null }): string {
  return [it.spec, it.stockLengthMm != null ? `cây ${fmtQty(it.stockLengthMm)} mm` : ''].filter(Boolean).join(' · ')
}
