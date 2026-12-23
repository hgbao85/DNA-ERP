import type { SupplierOrderItem } from '../../../services/supplier-orders-api'
import { fmtQty } from '../../../utils/numberFormat'

/**
 * Dòng "Tổng theo vật tư" của màn Đơn đặt hàng (22/12/2026, số lẻ hàng đếm): các dòng cùng vật tư + quy cách (+ chiều dài cây) trong
 * 1 đơn được gom thành nhóm; BE đã tính sẵn tổng đã làm tròn lên (`groupPurchaseQty`) và phần chênh (`roundUpQty`, nằm ở dòng mang chênh).
 * Số từng lệnh vẫn hiện lẻ - chỉ dòng tổng là số nguyên với vật tư đếm.
 */
export interface OrderGroupTotal {
  groupKey: string
  materialName: string
  unit: string
  /** Tổng số mua của nhóm (đã làm tròn lên với vật tư đếm). */
  total: number
  /** Phần làm tròn lên của nhóm (0 = không có). */
  roundUpQty: number
  count: number
  /** Chỉ có khi vật tư này có từ 2 nhóm (2 kho nhận) trong đơn: để nhãn ghi rõ kho. */
  warehouseCode?: string
}

export interface GroupedOrderItems {
  /** Dòng của đơn, xếp để các dòng cùng nhóm đứng cạnh nhau (giữ thứ tự xuất hiện đầu tiên của nhóm). */
  ordered: SupplierOrderItem[]
  /** id dòng CUỐI của nhóm -> dòng tổng vẽ ngay sau dòng đó. Chỉ có khi nhóm từ 2 dòng trở lên hoặc có làm tròn. */
  totalAfter: Map<string, OrderGroupTotal>
}

const round4 = (n: number) => Math.round(n * 10000) / 10000

/** BE cũ (không có `groupKey`) -> mỗi dòng một nhóm riêng, không có dòng tổng. */
export function groupOrderItems(items: SupplierOrderItem[]): GroupedOrderItems {
  const groups = new Map<string, SupplierOrderItem[]>()
  for (const it of items) {
    const key = it.groupKey ?? `#${it.id}`
    const list = groups.get(key)
    if (list) list.push(it)
    else groups.set(key, [it])
  }
  // Vật tư có từ 2 nhóm (2 kho nhận) trong đơn thì dòng Tổng phải ghi kho.
  const matGroupCount = new Map<string, number>()
  for (const list of groups.values()) {
    const f = list[0]
    const mk = `${f.materialCode}|${f.spec ?? ''}|${f.stockLengthMm ?? ''}`
    matGroupCount.set(mk, (matGroupCount.get(mk) ?? 0) + 1)
  }
  const ordered: SupplierOrderItem[] = []
  const totalAfter = new Map<string, OrderGroupTotal>()
  for (const [key, list] of groups) {
    ordered.push(...list)
    const roundUpQty = round4(list.reduce((s, it) => s + (it.roundUpQty ?? 0), 0))
    if (list[0].groupKey == null || (list.length < 2 && roundUpQty <= 0)) continue
    const sum = round4(list.reduce((s, it) => s + it.purchaseQty, 0))
    const multiWh = (matGroupCount.get(`${list[0].materialCode}|${list[0].spec ?? ''}|${list[0].stockLengthMm ?? ''}`) ?? 0) >= 2
    totalAfter.set(list[list.length - 1].id, {
      groupKey: key,
      materialName: list[0].materialName,
      unit: list[0].unit,
      total: list[0].groupPurchaseQty ?? sum,
      roundUpQty,
      count: list.length,
      ...(multiWh && list[0].warehouseCode ? { warehouseCode: list[0].warehouseCode } : {}),
    })
  }
  return { ordered, totalAfter }
}

/** "Tổng Đinh vít: 1.054 Cái (làm tròn lên +0,43)". */
export function groupTotalText(t: OrderGroupTotal, warehouseName?: (code: string) => string): string {
  const wh = t.warehouseCode ? ` (${warehouseName ? warehouseName(t.warehouseCode) : t.warehouseCode})` : ''
  const note = t.roundUpQty > 0 ? ` (làm tròn lên +${fmtQty(t.roundUpQty)})` : ''
  return `Tổng ${t.materialName}${wh}: ${fmtQty(t.total, 4, t.unit)}${note}`
}

/** Nhãn ở dòng mang chênh: "làm tròn lên +0,8" (thay cho "mua dư"); null = dòng không mang chênh. */
export function roundUpNoteText(it: Pick<SupplierOrderItem, 'roundUpQty'>): string | null {
  return it.roundUpQty != null && it.roundUpQty > 0 ? `làm tròn lên +${fmtQty(it.roundUpQty)}` : null
}
