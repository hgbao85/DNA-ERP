/**
 * Kiểm số nhận hàng mua của vật tư tính theo đơn vị đếm (cái, tấm, gói...) - 22/12/2026.
 * `countable` do BE trả trên dòng mua; FE không tự giữ danh sách đơn vị. BE vẫn kiểm lại khi nhận (400 nếu lẻ mà không quy đổi).
 *  - Không quy đổi, số nhận lẻ: lỗi đỏ, khoá nút (BE chặn).
 *  - Có quy đổi (nhập ô số theo đơn vị bên bán), quy ra lẻ: chỉ nhắc kiểm đếm, không khoá (BE chỉ cảnh báo).
 */

const round4 = (n: number) => Math.round(n * 10_000) / 10_000
const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

export interface ReceiveQtyIssue {
  level: 'error' | 'warn'
  message: string
}

export function receiveQtyIssue(input: {
  countable: boolean
  /** Có nhập ô số theo đơn vị bên bán (> 0). */
  hasConversion: boolean
  total: number
  unit: string
  rate?: number
  supplierUnit?: number
}): ReceiveQtyIssue | null {
  const { countable, hasConversion, total, unit } = input
  if (!countable || !(total > 0)) return null
  if (Math.abs(round4(total) - Math.round(total)) < 1e-9) return null
  // Ô1 = 1 hoặc Ô2 = 1 thì không có phép nhân thật: coi như không quy đổi (BE cũng chặn).
  const isOne = (v?: number) => v != null && round4(v) === 1
  const realConversion = hasConversion && !isOne(input.rate) && !isOne(input.supplierUnit)
  if (!realConversion) {
    return {
      level: 'error',
      message: `Hàng tính theo ${unit}: số nhận phải là số nguyên (đang nhập ${fmt(total)}). Kiểm đếm lại hàng rồi nhập số nguyên.`,
    }
  }
  const parts = input.rate != null && input.supplierUnit != null ? ` (${fmt(input.rate)} × ${fmt(input.supplierUnit)})` : ''
  return {
    level: 'warn',
    message: `Số nhận quy ra ${fmt(total)} ${unit} không nguyên${parts}. Hàng tính theo ${unit} nên tồn kho phải là số nguyên: kiểm đếm lại hàng thật.`,
  }
}
