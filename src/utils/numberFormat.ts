/**
 * Ghi số kiểu Việt dùng chung cho các màn cắt sắt và bản in (13/11/2026, review UI mục 8 + 21):
 * chiều dài cây "5.030 mm", phần trăm "0,38%", số cây "6 cây". Dấu chấm ngăn nghìn, dấu phẩy thập phân.
 *
 * - `fmtNum` / `fmtMm` / `fmtBars` không phụ thuộc ICU của máy (cùng cách các màn cũ đang làm bằng regex).
 * - `fmtPercent` / `fmtPct` giữ đúng cách cũ của `fmtPercent` (toLocaleString 'vi-VN') để số % không đổi so với trước.
 * - Thiếu số (null / undefined / chuỗi rỗng / NaN) -> "—".
 */

const DASH = '—';

function toNumber(n: number | string | null | undefined): number | null {
  if (n == null || n === '') return null;
  const v = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(v) ? v : null;
}

/**
 * 5030 -> "5.030"; 427.5 -> "427,5"; -1200 -> "-1.200".
 * `digits` = số chữ số thập phân cố định (làm tròn); bỏ trống = giữ tối đa 3 số lẻ, bỏ số 0 thừa.
 */
export function fmtNum(n: number | string | null | undefined, digits?: number): string {
  const v = toNumber(n);
  if (v == null) return DASH;
  const abs = Math.abs(v);
  const s = digits != null ? abs.toFixed(digits) : String(Math.round(abs * 1000) / 1000);
  const [int, dec] = s.split('.');
  const out = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? `,${dec}` : '');
  // Không ghi "-0" / "-0,00" khi số âm làm tròn về 0.
  return v < 0 && /[1-9]/.test(out) ? `-${out}` : out;
}

/**
 * Số lượng / định mức kiểu Việt, giữ tối đa `maxDigits` số lẻ (mặc định 4), bỏ số 0 thừa (rà giao diện 11/12/2026):
 * 1.1978 -> "1,1978"; 1318.2 -> "1.318,2"; 1129 -> "1.129"; null -> "—". Kèm đơn vị: fmtQty(2.5, 4, 'Kg') -> "2,5 Kg".
 */
export function fmtQty(n: number | string | null | undefined, maxDigits = 4, unit?: string): string {
  const v = toNumber(n);
  if (v == null) return DASH;
  let out = fmtNum(v, maxDigits);
  if (out.includes(',')) out = out.replace(/0+$/, '').replace(/,$/, '');
  return unit ? `${out} ${unit}` : out;
}

/**
 * Làm tròn LÊN hàng đếm, bỏ phần lố rất nhỏ (< 0,001) trên số nguyên dương (23/12/2026; cùng công thức BE roundUpQty).
 * Tính bằng phần vạn nguyên để tránh sai số số thực: 2,0009 -> 2; 2,001 -> 3; 0,0009 -> 1.
 */
export function roundUpCountQty(v: number): number {
  const u = Math.round(v * 10_000);
  const n = Math.floor(u / 10_000);
  return n >= 1 && u - n * 10_000 < 10 ? n : Math.ceil(u / 10_000);
}

/**
 * Số lượng để HIỆN (không đổi số lưu): vật tư đếm (`roundUp`) làm tròn LÊN số nguyên (round4 trước để 3,00000001 không thành 4),
 * vật tư khác giữ như `fmtQty`. fmtQtyDisplay(1053.57, true) -> "1.054"; (1053.57, false) -> "1.053,57".
 */
export function fmtQtyDisplay(n: number | string | null | undefined, roundUp: boolean | null | undefined, maxDigits = 4, unit?: string): string {
  const v = toNumber(n);
  if (v == null) return DASH;
  if (!roundUp) return fmtQty(v, maxDigits, unit);
  return fmtQty(roundUpCountQty(v), maxDigits, unit);
}

/**
 * Nhãn "tổng theo vật tư" cho màn theo từng lệnh (Vật tư cần về, Xem nhanh Giám đốc): số từng dòng giữ lẻ, thêm
 * "cả vật tư còn thiếu 4 Cuộn" (đã làm tròn lên). Chỉ khi vật tư đếm (`roundUp`) và có từ 2 dòng (tổng khác số của dòng này) hoặc tổng lẻ.
 * BE cũ (thiếu `roundUp` / `materialRemainingTotal`) -> null.
 */
export function remainTotalNote(row: { roundUp?: boolean | null; remainingQty: number; materialRemainingTotal?: number | null; unit: string }): string | null {
  const total = row.materialRemainingTotal
  if (!row.roundUp || total == null || !Number.isFinite(total)) return null
  const t = Math.round(total * 10000) / 10000
  const isWhole = Math.abs(t - Math.round(t)) < 1e-9
  const sameAsRow = Math.abs(t - Math.round(row.remainingQty * 10000) / 10000) < 1e-9
  if (sameAsRow && isWhole) return null
  return `cả vật tư còn thiếu ${fmtQtyDisplay(t, true, 4, row.unit)}`
}

/** 5030 -> "5.030 mm"; 2.5 -> "2,5 mm". */
export function fmtMm(n: number | string | null | undefined): string {
  const v = toNumber(n);
  return v == null ? DASH : `${fmtNum(v)} mm`;
}

/** 6 -> "6 cây"; 1200 -> "1.200 cây". */
export function fmtBars(n: number | string | null | undefined): string {
  const v = toNumber(n);
  return v == null ? DASH : `${fmtNum(v)} cây`;
}

/** 0.3 -> "0,30" (chỉ phần số, không kèm %). Giữ nguyên cách cũ của `fmtPercent` ở utils/cutMachine. */
export function fmtPercent(n: number | string, digits = 2): string {
  return Number(n).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 0.3 -> "0,30%"; (1, 0) -> "1%". */
export function fmtPct(n: number | string | null | undefined, digits = 2): string {
  const v = toNumber(n);
  return v == null ? DASH : `${fmtPercent(v, digits)}%`;
}
