// 01/12/2026 (Việc 4): luật chiều dài cây khi xuất sắt - thủ kho không đổi chiều dài khác phương án cắt đã duyệt.
// Hàm thuần để test; XuatSatPage chỉ gọi.
import type { BeSteelIssuePlanItem } from '../../../services/steel-issues-api'

type LengthEntry = NonNullable<BeSteelIssuePlanItem['lengths']>[number]

const fmtLen = (n: number) => n.toLocaleString('vi-VN')

/** Phương án có ghi chiều dài cây (phương án cũ trước 26/08 thì không: cho nhập tay như cũ). */
export function hasPlanLengths(item: Pick<BeSteelIssuePlanItem, 'lengths'>): boolean {
  return (item.lengths?.length ?? 0) > 0
}

/** "6050mm" hoặc "6000mm / 6050mm". */
export function planLengthsText(item: Pick<BeSteelIssuePlanItem, 'lengths'>): string {
  return (item.lengths ?? []).map(e => `${e.lengthMm}mm`).join(' / ')
}

/** Cây lẻ = chiều dài trong phương án khác chiều dài chuẩn mua về (bestStockLengthMm). */
export function isOddLength(item: { bestStockLengthMm?: number | null }, lengthMm: number): boolean {
  return item.bestStockLengthMm != null && lengthMm !== item.bestStockLengthMm
}

/** Câu chặn khi chiều dài không thuộc phương án; null = hợp lệ (hoặc phương án cũ không có chiều dài để so). */
export function lengthGuard(item: Pick<BeSteelIssuePlanItem, 'lengths'> & { bestStockLengthMm?: number | null }, len: number): string | null {
  if (!hasPlanLengths(item)) return null
  if (item.lengths!.some(e => e.lengthMm === len)) return null
  const lens = planLengthsText(item)
  const allOdd = item.lengths!.every(e => isOddLength(item, e.lengthMm))
  if (allOdd) {
    return `Phương án cắt chỉ dùng cây ${lens}, không thêm cây ${len}mm vào phiếu. Cây ${lens} chưa có trong kho Phôi - báo người lập kế hoạch tính lại phương án.`
  }
  return `Phương án cắt chỉ dùng cây ${lens}, không thêm cây ${len}mm vào phiếu. Cây ${lens} chưa có trong kho thì chờ Mua hàng mua về, hoặc báo người lập kế hoạch tính lại phương án.`
}

/**
 * Chiều dài hiệu lực của ô "Dài cây": giá trị đã chọn chỉ dùng nếu nằm trong chiều dài của phương án hiện tại
 * (phương án cũ không có chiều dài thì dùng nguyên giá trị nhập tay); ngược lại dùng chiều dài đề xuất.
 */
export function effectiveBarLen(item: Pick<BeSteelIssuePlanItem, 'lengths'>, chosen: string | undefined, suggested: number): string {
  if (chosen === undefined) return String(suggested)
  if (!hasPlanLengths(item)) return chosen
  return item.lengths!.some(e => String(e.lengthMm) === chosen) ? chosen : String(suggested)
}

/** Chữ phụ cạnh số tồn: tồn 0 mà còn phải xuất = chưa có cây đó (cây chuẩn: chờ mua về; cây lẻ: báo tính lại phương án). null = không cần. */
export function stockPendingHint(e: Pick<LengthEntry, 'lengthMm' | 'requiredBars' | 'issuedBars' | 'physicalStockQty'>, isOdd = false): string | null {
  if (e.physicalStockQty === 0 && e.requiredBars - e.issuedBars > 0) {
    return isOdd
      ? `chưa có cây ${e.lengthMm}mm trong kho Phôi - báo người lập kế hoạch tính lại phương án`
      : `chưa có cây ${e.lengthMm}mm, chờ mua về`
  }
  return null
}

/** Dòng phụ "Kho đang có ..." (cây khác chiều dài phương án). null khi không có. */
export function otherStockText(item: Pick<BeSteelIssuePlanItem, 'otherStock'>): string | null {
  const o = (item.otherStock ?? []).filter(x => x.qty > 0)
  if (o.length === 0) return null
  return `Kho đang có: ${o.map(x => `${fmtLen(x.qty)} cây ${fmtLen(x.lengthMm)}mm`).join(', ')} (không dùng cho lệnh này)`
}

/** Gợi ý cho thủ kho: muốn cắt tạm bằng cây khác thì không tự đổi được. */
export const OTHER_STOCK_NOTE = 'Muốn cắt tạm bằng cây đang có thì báo người lập kế hoạch tính lại phương án.'
