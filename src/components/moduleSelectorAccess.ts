import type { User } from '../context/AuthContext'
import { resolveDefaultModule } from '../utils/resolveDefaultModule'

// Luật truy cập thẻ phân hệ ở trang chọn phân hệ (ModuleSelector) - tách ra hàm thuần để test (19/11/2026).
// Quyền các thẻ cũ giữ NGUYÊN như khi viết inline; chỉ thêm thẻ 'boss' (Giám đốc, không mfgRole).

/** Phần của user mà luật truy cập cần đọc. */
export interface ModuleAccessUser {
  role?: string | null
  mfgRole?: string | null
  isSale?: boolean | null
  isPurchaser?: boolean | null
  isProductPlanner?: boolean | null
  isMaterialsManager?: boolean | null
  isWeavingCoordinator?: boolean | null
}

/** Các phân hệ đã làm xong (thẻ khác hiện "SẮP RA MẮT"). */
export const IMPLEMENTED_MODULE_IDS = ['boss', 'sales', 'production', 'purchasing', 'inbound_warehouse', 'production_plan'] as const

export function isModuleImplemented(moduleId: string): boolean {
  return (IMPLEMENTED_MODULE_IDS as readonly string[]).includes(moduleId)
}

/** Phân hệ Admin được mở thêm (ngoài Quản trị) để làm thay Kinh doanh / Kế hoạch SX. */
export const ADMIN_DELEGATE_MODULES = ['sales', 'production_plan'] as const

/** User có được bấm vào thẻ phân hệ này không. Thẻ chưa làm luôn false. */
export function isModuleAccessible(moduleId: string, user: ModuleAccessUser | null | undefined): boolean {
  if (!isModuleImplemented(moduleId)) return false
  const isBoss = user?.role === 'BOSS'
  switch (moduleId) {
    // Trùng isDirector(): BOSS không mfgRole.
    case 'boss':            return isBoss && !user?.mfgRole
    case 'sales':           return (isBoss && !user?.mfgRole) || !!user?.isSale
    case 'production':      return isBoss || !!user?.mfgRole
    case 'purchasing':      return (isBoss && !user?.mfgRole) || !!user?.isPurchaser
    case 'inbound_warehouse':
      if (user?.mfgRole || user?.isProductPlanner || user?.isPurchaser || user?.isSale) return false
      return user?.role === 'WAREHOUSE_STAFF' || isBoss
    case 'production_plan': return (isBoss && !user?.mfgRole) || !!user?.isProductPlanner
    default:                return false
  }
}

/**
 * 01/12/2026 (L-03): có được MỞ phân hệ này (qua URL ?m=... hoặc state) không: đúng phân hệ mặc định của
 * tài khoản, hoặc (chỉ Giám đốc thuần) thẻ được phép ở trang chọn. Sếp thuần gõ ?m=admin / materials_manager -> false.
 */
export function canOpenModule(moduleId: string | null | undefined, user: ModuleAccessUser | null | undefined): boolean {
  if (!moduleId || !user) return false
  if (moduleId === resolveDefaultModule(user as User)) return true
  // 22/12/2026: Admin được mở thêm Kinh doanh + Kế hoạch SX để tạo đơn / lệnh SX thay (menu Quản trị › Làm thay nghiệp vụ).
  if (user.role === 'ADMIN') return (ADMIN_DELEGATE_MODULES as readonly string[]).includes(moduleId)
  // Chỉ Giám đốc thuần (BOSS không mfgRole) được chọn phân hệ khác; mọi tài khoản khác chỉ nhận đúng phân hệ mặc định như luật cũ.
  const isPureBoss = user.role === 'BOSS' && !user.mfgRole
  return isPureBoss && isModuleAccessible(moduleId, user)
}
