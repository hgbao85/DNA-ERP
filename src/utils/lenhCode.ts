/**
 * Phần A – Đợt 2 (V3-1): số LSX nhà máy (vd MY-313, GP-176) làm MÃ LỆNH hiển thị chính. CÙNG LUẬT với BE
 * `src/common/utils/lenh-code.util.ts` - đổi 2 bên cùng lúc.
 *
 * - LSX gắn với DÒNG SKU (`lsxCode`, không trùng toàn hệ thống): "lệnh gốc" = 1 dòng SKU, lệnh gộp hiện đủ số các dòng.
 * - Mã hiển thị của 1 PI = các LSX KHÁC NHAU của các dòng, giữ thứ tự dòng, nối " + "; chưa dòng nào có LSX (lệnh cũ) thì mã PI.
 * - Màn chi tiết theo dòng SKU (Bảng mốc, dòng SKU trong PI) hiện LSX của CHÍNH dòng đó (`lineCode`).
 */

/**
 * Dạng chuẩn (10/12/2026, quản lý xưởng trả lời 3 câu số LSX: gõ y cột Lệnh của file Kế hoạch SX):
 * TIỀN TỐ-SỐ[-ĐUÔI][ (GHI CHÚ)], vd MY-313, GP-214-2, C24H-002, GP-190 (bàn), MY-324 (I41), C24H-001 (TIM IEA 0001).
 * Tiền tố: chữ cái đầu + tối đa 5 chữ cái / chữ số (C24H). Ghi chú trong ngoặc giữ đúng chữ người gõ (không in hoa).
 */
export const LSX_CODE_PATTERN = /^[A-Z][A-Z0-9]{0,5}-\d{1,6}(?:-\d{1,3})?(?: \([^()]{1,40}\))?$/
export const LSX_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{0,5}$/
export const LENH_CODE_SEPARATOR = ' + '
/** Câu báo khi số LSX sai dạng - giống BE (LSX_FORMAT_HINT). */
export const LSX_FORMAT_HINT = 'Số LSX phải dạng TIỀN TỐ-SỐ, vd MY-313, GP-214-2, C24H-002, GP-190 (bàn)'

/**
 * Bỏ trắng thừa, in hoa phần số lệnh (giữ nguyên chữ trong ngoặc): "my 313" / "MY_313" / "my313" -> "MY-313",
 * "gp 214 2" -> "GP-214-2", "gp-190(bàn)" -> "GP-190 (bàn)". Tiền tố có chữ số (C24H) phải có gạch / khoảng trắng trước số.
 * Không đúng dạng thì trả chuỗi đã in hoa, bỏ trắng.
 */
export function normalizeLsxCode(raw: string): string {
  const s = raw.normalize('NFC').trim().replace(/\s+/g, ' ')
  const withNote = /^(.*?)\s*\(\s*([^()]*?)\s*\)$/.exec(s)
  const head = (withNote ? withNote[1] : s).toUpperCase()
  const note = withNote?.[2] ?? ''
  const m =
    /^([A-Z][A-Z0-9]{0,5})[\s_-]+(\d{1,6})(?:[\s_-]+(\d{1,3}))?$/.exec(head) ??
    /^([A-Z]{1,6})(\d{1,6})$/.exec(head)
  if (!m) return s.toUpperCase().replace(/\s+/g, '')
  const code = `${m[1]}-${m[2]}${m[3] ? `-${m[3]}` : ''}`
  return note ? `${code} (${note})` : code
}

export function isValidLsxCode(code: string): boolean {
  return LSX_CODE_PATTERN.test(code)
}

/** "MY-313" -> "MY"; sai dạng -> null. */
export function lsxPrefixOf(code: string): string | null {
  return isValidLsxCode(code) ? code.slice(0, code.indexOf('-')) : null
}

/** "MY-313" -> "313", "GP-214-2 (bàn)" -> "214-2 (bàn)" (phần sau tiền tố); sai dạng -> null. */
export function lsxNumberOf(code: string): string | null {
  return isValidLsxCode(code) ? code.slice(code.indexOf('-') + 1) : null
}

/** Ô "Tiền tố số LSX" của Admin: "my, gp ,MY" -> ["MY","GP"] (bỏ trắng, in hoa, bỏ trùng, bỏ rỗng). */
export function parseLsxPrefixes(text: string): string[] {
  const out: string[] = []
  for (const part of text.split(/[,;\s]+/)) {
    const p = part.trim().toUpperCase()
    if (p && !out.includes(p)) out.push(p)
  }
  return out
}

/**
 * Lỗi dạng của 1 số LSX đã chuẩn hoá, null = hợp lệ. `prefixes` rỗng = mọi tiền tố đúng dạng (như BE). Câu báo lỗi để hiện
 * ngay dưới ô nhập; BE vẫn kiểm lại (trùng số chỉ BE biết).
 */
export function lsxCodeError(code: string, prefixes: readonly string[]): string | null {
  if (!isValidLsxCode(code)) return LSX_FORMAT_HINT
  const prefix = lsxPrefixOf(code)!
  if (prefixes.length > 0 && !prefixes.includes(prefix)) {
    return `Tiền tố ${prefix} chưa có trong Cấu hình hệ thống (đang có: ${prefixes.join(', ')})`
  }
  return null
}

/** Các LSX khác nhau (khác rỗng) của các dòng, giữ thứ tự dòng. */
export function lenhLsxCodes(items: readonly { lsxCode?: string | null }[] | null | undefined): string[] {
  const out: string[] = []
  for (const it of items ?? []) {
    const c = it?.lsxCode?.trim()
    if (c && !out.includes(c)) out.push(c)
  }
  return out
}

/** Mã lệnh hiển thị của 1 PI: LSX các dòng nối " + ", chưa có thì mã PI. */
export function lenhDisplayCode(pi: { code: string }, items: readonly { lsxCode?: string | null }[] | null | undefined): string {
  const codes = lenhLsxCodes(items)
  return codes.length > 0 ? codes.join(LENH_CODE_SEPARATOR) : pi.code
}

/** Mã của 1 DÒNG SKU: LSX của dòng, chưa có thì mã PI. */
export function lineCode(item: { lsxCode?: string | null }, piCode: string): string {
  return item.lsxCode?.trim() || piCode
}

/** Ô tìm kiếm "mã PI hoặc số LSX": khớp (không phân biệt hoa thường) mã PI, mã hiển thị hoặc bất kỳ LSX nào của các dòng. */
export function matchesLenhSearch(
  pi: { code?: string | null; displayCode?: string | null; items?: readonly { lsxCode?: string | null }[] | null },
  query: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const hay = [pi.code ?? '', pi.displayCode ?? '', ...lenhLsxCodes(pi.items)]
  return hay.some((v) => v.toLowerCase().includes(q))
}
