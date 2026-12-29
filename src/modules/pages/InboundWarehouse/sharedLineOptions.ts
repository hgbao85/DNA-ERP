/**
 * Danh sách vật tư cho dòng "Dùng chung" của phiếu xuất (tách khỏi PhieuXuatPage để test).
 * Luật cũ: vật tư không phải sắt (steelSubGroup null) nằm ở kho mình phụ trách.
 * Lỗi C (07/12/2026): thêm sắt phi / la tấm là VẬT TƯ VÀO của công thức đã bật tồn chung (BE cho qua, sắt khác vẫn chặn).
 */
import { isWorkshopBoundKind, warehouseKindOf, type WarehouseKind } from '../../../utils/warehouseKinds'

export interface SharedLineMaterial {
  id: string | number
  code: string
  isActive: boolean
  steelSubGroup: string | null
  warehouseCode?: string | null
  /** Vật tư tính theo đơn vị đếm (22/12/2026) - BE trả cờ thì ô số lượng chỉ nhận số nguyên. Thiếu (BE cũ) coi như không. */
  countable?: boolean
  /** Vật tư đánh dấu "Xuất dùng chung" (28/12/2026) - BE xuất theo tồn thật ở kho của thủ kho. */
  sharedIssue?: boolean
}

export interface SharedLineRecipe {
  inputMaterialId: string | number
  sharedPoolSince?: string | null
}

/** Id (chuỗi) các vật tư vào của công thức đã bật tồn chung. */
export function sharedPoolInputIds(recipes: readonly SharedLineRecipe[] | null | undefined): Set<string> {
  return new Set((recipes ?? []).filter(r => !!r.sharedPoolSince).map(r => String(r.inputMaterialId)))
}

export function sharedLineOptions<M extends SharedLineMaterial>(args: {
  materials: readonly M[] | null | undefined
  scope: string | null
  /** Mã vật tư có tồn > 0 ở kho mình (đá cắt đã chuyển sang kho Hàn...). */
  stockedHereIds?: ReadonlySet<string>
  sharedPoolInputIds?: ReadonlySet<string>
  /** Kho Thành phẩm / Phụ kiện (28/12/2026): chỉ hiện vật tư đánh dấu "Xuất dùng chung", vật tư khác vẫn xuất theo lệnh. */
  markedOnly?: boolean
  /** Cho test thay thế; mặc định theo utils/warehouseKinds. */
  kindOf?: (code: string | null | undefined) => WarehouseKind | null
}): M[] {
  const { materials, scope, stockedHereIds = new Set<string>(), sharedPoolInputIds: poolInputs = new Set<string>(), markedOnly = false } = args
  const kindOf = args.kindOf ?? warehouseKindOf
  const scopeKind = kindOf(scope)
  return (materials ?? [])
    .filter(m => {
      if (!m.isActive || !m.warehouseCode) return false
      if (markedOnly && !m.sharedIssue) return false
      // Sắt chỉ vào khi là vật tư vào của công thức đã bật; sắt khác xuất theo lệnh.
      if (m.steelSubGroup != null && !poolInputs.has(String(m.id))) return false
      return !scope
        || m.warehouseCode === scope
        || (isWorkshopBoundKind(scopeKind) && kindOf(m.warehouseCode) === scopeKind)
        || stockedHereIds.has(String(m.id))
    })
    .sort((a, b) => a.code.localeCompare(b.code))
}
