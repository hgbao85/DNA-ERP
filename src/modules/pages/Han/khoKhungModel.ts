/**
 * Kho khung hàn / Kho mảnh chờ đan - hàm thuần (không React), dùng chung KhungHanPage (Hàn) và ManhChoDanPage (Sơn).
 * 01/12/2026: mỗi dòng (= một ProductionOrder: SKU x PO trong một lệnh) ghi thêm số LỆNH và mã PO ở dòng phụ,
 * để hai dòng cùng tên sản phẩm phân biệt được. Không đổi cách nhóm, không đổi số.
 */
import type { BeProductionBatch } from '../../../services/production-batches-api'

export interface ManhRow {
  pieceId: string
  tenVatLieu: string
  soLuong: number
}

export interface SkuGroup {
  /** Khoá gộp là id thật của lệnh sản xuất (không gộp theo tên hiển thị). */
  productionOrderId: string
  productName: string
  /** Mã PI (khoá nội bộ), đổi sang mã lệnh khi hiển thị. null = SKU chưa gom vào lệnh nào. */
  piCode: string | null
  /** Mã đơn hàng (PO) hiển thị. */
  salesOrderCode: string | null
  tong: number
  manhs: ManhRow[]
}

export const KHONG_RO_SAN_PHAM = 'Không xác định được sản phẩm'

/** Chỉ lô KCS đã duyệt (reportedQty là số đạt) mới vào kho. */
export function chiLoQcDone(batches: BeProductionBatch[] | null | undefined): BeProductionBatch[] {
  return (batches ?? []).filter(b => b.status === 'QC_DONE')
}

/** Đổi chuỗi mã PI (có thể nhiều mã nối ", ") sang mã lệnh bằng hàm tra `lenhOf`. */
export function maLenhText(piCode: string | null, lenhOf: (c: string) => string): string | null {
  const parts = (piCode ?? '').split(', ').map(s => s.trim()).filter(Boolean)
  return parts.length ? parts.map(p => lenhOf(p)).join(', ') : null
}

/** Nhóm các lô QC_DONE theo ProductionOrder; cùng tên thì xếp theo lệnh rồi PO cho ổn định giữa các lần tải. */
export function groupQcDoneBatches(
  batches: BeProductionBatch[] | null | undefined,
  plans: Record<string, { productName?: string | null } | undefined> | null | undefined,
): SkuGroup[] {
  const byOrder = new Map<string, SkuGroup>()
  for (const b of chiLoQcDone(batches)) {
    const productName = plans?.[b.productionOrderId]?.productName ?? KHONG_RO_SAN_PHAM
    let g = byOrder.get(b.productionOrderId)
    if (!g) {
      g = { productionOrderId: b.productionOrderId, productName, piCode: b.piCode ?? null, salesOrderCode: b.salesOrderCode ?? null, tong: 0, manhs: [] }
      byOrder.set(b.productionOrderId, g)
    }
    g.tong += b.reportedQty
    const manh = g.manhs.find(m => m.pieceId === b.pieceId)
    if (manh) manh.soLuong += b.reportedQty
    else g.manhs.push({ pieceId: b.pieceId, tenVatLieu: `${b.pieceName} — ${b.pieceCode}`, soLuong: b.reportedQty })
  }
  return Array.from(byOrder.values()).sort((a, b) =>
    a.productName.localeCompare(b.productName)
    || (a.piCode ?? '').localeCompare(b.piCode ?? '')
    || (a.salesOrderCode ?? '').localeCompare(b.salesOrderCode ?? '')
    || a.productionOrderId.localeCompare(b.productionOrderId))
}

/** "Lệnh PBA-1 · PO PB-DH-A": thiếu lệnh thì "Chưa gắn lệnh", thiếu PO thì bỏ đoạn PO. */
export function lenhPoText(g: Pick<SkuGroup, 'piCode' | 'salesOrderCode'>, lenhOf: (c: string) => string): string {
  const lenh = maLenhText(g.piCode, lenhOf)
  return [lenh ? `Lệnh ${lenh}` : 'Chưa gắn lệnh', g.salesOrderCode ? `PO ${g.salesOrderCode}` : null].filter(Boolean).join(' · ')
}

/** Dòng phụ trang tổng: "Lệnh PBA-1 · PO PB-DH-A · 2 loại mảnh". */
export function khoFrameSubtitle(g: Pick<SkuGroup, 'piCode' | 'salesOrderCode' | 'manhs'>, lenhOf: (c: string) => string): string {
  return `${lenhPoText(g, lenhOf)} · ${g.manhs.length} loại mảnh`
}
