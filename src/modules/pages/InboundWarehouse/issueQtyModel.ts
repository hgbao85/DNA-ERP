/**
 * Ô số xuất kho của vật tư tính theo đơn vị đếm (cái, tấm, gói...) - 22/12/2026.
 * Cờ `countable` do BE trả trong kế hoạch xuất; FE KHÔNG tự giữ danh sách đơn vị.
 * Hàng đếm: ô chỉ nhận số nguyên, BE đã làm tròn lên phần còn lại (0,24 cuộn -> 1) nên trần ở đây là số nguyên.
 * Hàng không đếm (kg, lít, m): giữ tối đa 4 số lẻ như cũ.
 */

const round4 = (v: number) => Math.round(v * 1e4) / 1e4

/** Số nguyên tối đa ô được nhận: hàng đếm bỏ phần lẻ của trần, hàng khác giữ nguyên trần. */
export function issueInputMax(max: number, countable: boolean): number {
  const m = Math.max(0, round4(max))
  return countable ? Math.floor(m) : m
}

/**
 * Chuẩn hoá chuỗi đang gõ vào ô xuất. Trả null = bỏ phím vừa gõ (giữ giá trị cũ); trả chuỗi = giá trị mới của ô.
 * Hàng đếm: số lẻ bị đưa về số nguyên (bỏ phần lẻ), kẹp trần. Hàng khác: chặn quá 4 số lẻ, kẹp trần.
 */
export function normalizeIssueInput(raw: string, opts: { countable: boolean; max?: number }): string | null {
  if (raw === '') return ''
  const { countable, max } = opts
  if (countable) {
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) return null
    const whole = Math.floor(round4(n))
    if (max != null && whole > issueInputMax(max, true)) return String(issueInputMax(max, true))
    return String(whole)
  }
  if (!/^\d*\.?\d{0,4}$/.test(raw)) return null
  if (max != null && Number(raw) > max) return String(max)
  return raw
}

/** Số sẽ đưa vào phiếu từ chuỗi trong ô (rỗng = lấy hết phần còn lại), đã kẹp trong [0, trần]. */
export function issueQtyFromInput(raw: string | undefined, remaining: number, countable: boolean): number {
  const max = issueInputMax(remaining, countable)
  const typed = round4(Number(raw ?? max) || 0)
  const n = countable ? Math.floor(typed) : typed
  return Math.max(0, Math.min(max, n))
}

/** Số ghi lẻ (không nguyên) của hàng đếm: dùng để khoá nút / báo đỏ khi chuỗi chưa được chuẩn hoá. */
export function isFractionalForCountable(raw: string, countable: boolean): boolean {
  if (!countable || raw === '') return false
  const n = Number(raw)
  return Number.isFinite(n) && Math.abs(n - Math.round(n)) > 1e-9
}

/** Vật tư cấp theo hộp (26/12/2026, đinh F10): số hộp gợi ý = phần còn thiếu làm tròn lên hộp chẵn. */
export function suggestPacks(remaining: number, packQty: number): number {
  const rest = round4(remaining)
  return rest > 0 ? Math.ceil(rest / packQty) : 0
}

/** Số hộp đang gõ -> số đơn vị gốc ghi vào phiếu (hộp lẻ như 0,5 làm tròn về đơn vị nguyên). */
export function packsToQty(packs: string, packQty: number): number {
  const n = Number(packs)
  return Number.isFinite(n) && n > 0 ? Math.round(n * packQty) : 0
}

/** Chữ số hộp của 1 số lượng: "2 hộp", "0,5 hộp". */
export function packsText(qty: number, packQty: number): string {
  return `${(qty / packQty).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} hộp`
}
