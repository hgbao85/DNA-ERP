import type { BeAccessoryIssuePlanItem } from '../../../services/accessory-issues-api'
import { roundUpCountQty } from '../../../utils/numberFormat'

/**
 * Phụ kiện theo lệnh (12/12/2026) - gom kế hoạch BE thành "đơn" cho màn Xuất theo đơn hàng (WarehouseXuatPage), cùng khuôn
 * packagingItemsToOrders(). Mã đơn có tiền tố 'pk:' để không trùng đơn đóng gói của cùng lệnh SX (2 đơn khác loại cùng 1 lệnh).
 */
export interface AccessoryOrderSummary { id: string; poNumber: string; salesOrderCode: string | null; piCode: string }

export interface AccessoryOrderLine {
  id: string
  materialName: string
  unit: string
  plannedQty: number
  /** Số còn xuất được NGAY: min(định mức còn lại, tồn khả dụng). */
  availableQty: number
  confirmedQty: number
  inputQty: string
  /** Vật tư tính theo đơn vị đếm (22/12/2026): ô xuất chỉ nhận số nguyên. */
  countable?: boolean
  /** Rà soát 18/12/2026: số đang trên phiếu XK chờ ký (đã trừ khỏi availableQty). */
  pendingSlipQty?: number
}

export interface AccessoryOrder {
  id: string
  kind: 'accessory'
  productionOrderId: string
  ref: string
  counterpart: string
  date: string
  poNumber: string
  piCode: string
  skuName?: string
  lines: AccessoryOrderLine[]
}

export const accessoryOrderId = (productionOrderId: string) => `pk:${productionOrderId}`

/** Số còn xuất được ngay của 1 dòng: không vượt định mức còn lại, không vượt tồn khả dụng (null = chưa gán kho -> 0). */
export function accessoryIssuableQty(item: Pick<BeAccessoryIssuePlanItem, 'remainingToIssue' | 'availableQty' | 'countable'>): number {
  const available = item.availableQty ?? 0
  // Hàng đếm (22/12/2026): giữ chỗ của lệnh khác lẻ (khả dụng 0,84) vẫn cho xuất 1 - BE so với khả dụng làm tròn lên, và vẫn chặn theo tồn thật.
  const availableCap = item.countable ? roundUpCountQty(available) : available
  return Math.max(0, Math.min(item.remainingToIssue, availableCap))
}

/** Cột "Còn lại": hàng đếm đã xuất >= định mức (xuất làm tròn lên) thì 0, không hiện số âm; hàng không đếm giữ như cũ. */
export function lineRemainingQty(line: { plannedQty: number; confirmedQty: number; countable?: boolean }): number {
  const rest = line.plannedQty - line.confirmedQty
  return line.countable && rest < 0 ? 0 : rest
}

/** Chỉ giữ dòng của đúng kho thủ kho (materialWarehouseCode === scope), gom theo lệnh SX theo thứ tự danh sách lệnh. */
export function accessoryItemsToOrders(
  summaries: AccessoryOrderSummary[],
  plan: BeAccessoryIssuePlanItem[],
  scope: string,
  now: string = new Date().toISOString(),
): AccessoryOrder[] {
  const byPo = new Map<string, BeAccessoryIssuePlanItem[]>()
  for (const item of plan) {
    if (item.materialWarehouseCode !== scope) continue
    const arr = byPo.get(item.productionOrderId) ?? []
    arr.push(item)
    byPo.set(item.productionOrderId, arr)
  }
  return summaries
    .filter(o => (byPo.get(o.id)?.length ?? 0) > 0)
    .map(o => {
      const items = byPo.get(o.id) ?? []
      const displayCode = o.salesOrderCode ?? '—'
      return {
        id: accessoryOrderId(o.id),
        kind: 'accessory' as const,
        productionOrderId: o.id,
        ref: displayCode,
        counterpart: 'Phụ kiện theo lệnh',
        date: now,
        poNumber: displayCode,
        piCode: o.piCode,
        skuName: items[0]?.productName,
        lines: items.map(it => ({
          id: it.materialId,
          materialName: `${it.materialCode} — ${it.materialName}${it.fromWoodPiece ? ' (mảnh gỗ)' : ''}`,
          unit: it.materialUnit,
          plannedQty: it.requiredQty,
          availableQty: accessoryIssuableQty(it),
          countable: it.countable,
          confirmedQty: it.issuedQty,
          inputQty: '',
          pendingSlipQty: it.pendingSlipQty ?? 0,
        })),
      }
    })
}
