/**
 * Nhãn dòng mua (lỗi C, 07/12/2026): dòng mua GỘP cho tồn chung của xưởng (`sharedPool = true`) không thuộc riêng lệnh nào -
 * Mua hàng thấy nhãn "Mua tồn chung" cạnh tên vật tư ở dòng đề xuất / Lệnh mua vật tư. Dòng thường: không nhãn.
 */
export const SHARED_POOL_LABEL = 'Mua tồn chung'

export function purchaseLineLabel(item: { sharedPool?: boolean | null } | null | undefined): string | null {
  return item?.sharedPool === true ? SHARED_POOL_LABEL : null
}
